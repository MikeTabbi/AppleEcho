"""The data service: resolves mode, consent and source status into one active dataset.

It is the single place that decides which provider's records analytics may read:

* **Synthetic mode** (the default) reads the synthetic provider. A developer may switch categories
  off in the synthetic preview to see how a recap handles missing sources.
* **Real mode** reads authorized data from this Mac. A category is usable only when the user has
  consented to it in AppleEcho, the operating system allows it (simulated in this phase), and its
  provider reports it available. In Phase 2.5 the Apple providers are placeholders and the phase
  gate is closed, so real mode never has records, and the API says so instead of falling back to
  synthetic data.

Every combination of these inputs has a *generation* key. Cached results are stored under it and
the cache is emptied on every change, so a result computed for one mode, source set or privacy
rule can never be served for another.
"""

import hashlib
import json
import threading
from collections import OrderedDict
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from datetime import UTC, datetime

from pydantic import BaseModel

from appleecho.config import Settings
from appleecho.consent import EXPLANATION_VERSION, CategoryConsent, PersistedState, StateStore
from appleecho.providers import (
    REAL_DATA_EXTRACTION_ENABLED,
    USABLE_STATUSES,
    Completeness,
    DataCategory,
    DataMode,
    DataProvider,
    PermissionState,
    SourceStatus,
    SyntheticDataProvider,
    apple_providers,
)

CACHE_SIZE = 8


class SourceState(BaseModel):
    category: DataCategory
    status: SourceStatus
    reason: str
    permission: PermissionState
    completeness: Completeness
    consented: bool
    provider: str
    simulated: bool


@dataclass(frozen=True, slots=True)
class ActiveData:
    mode: DataMode
    sources: tuple[SourceState, ...]
    usable: frozenset[DataCategory]
    provider: DataProvider | None  # who supplies records; None means no records may be read
    blocked_reason: str | None  # why ``provider`` is None
    generation: str
    contact_rules: dict[int, str]

    @property
    def completeness(self) -> Completeness:
        values = {s.completeness for s in self.sources if s.category in self.usable}
        if not values:
            return Completeness.UNKNOWN
        if values == {Completeness.COMPLETE}:
            return Completeness.COMPLETE
        return Completeness.PARTIAL if Completeness.PARTIAL in values else Completeness.UNKNOWN


_CONDITION_PERMISSION = {
    "not_determined": PermissionState.NOT_DETERMINED,
    "granted": PermissionState.GRANTED,
    "denied": PermissionState.DENIED,
    "source_missing": PermissionState.GRANTED,
    "source_error": PermissionState.GRANTED,
}


def consent_is_current(consent: CategoryConsent) -> bool:
    """Consent counts only if it was given to the explanation the API shows now.

    A material change to an explanation bumps ``EXPLANATION_VERSION``, and an older "yes" (or one
    recorded without a version) stops counting until the user reads and confirms the new text.
    """
    return consent.enabled and consent.explanation_version == EXPLANATION_VERSION


class DataService:
    def __init__(
        self,
        settings: Settings,
        *,
        synthetic: DataProvider | None = None,
        real_sources: Iterable[DataProvider] | None = None,
        real_store: DataProvider | None = None,
        clock: Callable[[], datetime] | None = None,
    ) -> None:
        self.settings = settings
        self.store = StateStore(settings.state_dir)
        self._state = self.store.load()
        self.synthetic = synthetic or SyntheticDataProvider(settings.dataset_path)
        self.real_sources: dict[DataCategory, DataProvider] = {}
        for provider in real_sources if real_sources is not None else apple_providers():
            if provider.mode is not DataMode.REAL:
                raise ValueError("Real sources must be real-mode providers.")
            for category in provider.categories:
                self.real_sources[category] = provider
        # The normalized store of imported real data (Phase 4). None until then.
        if real_store is not None and real_store.mode is not DataMode.REAL:
            raise ValueError("The real store must be a real-mode provider.")
        self.real_store = real_store
        self.clock = clock or (lambda: datetime.now(UTC))
        self._lock = threading.RLock()
        self._cache: OrderedDict[tuple[str, int], object] = OrderedDict()
        self._epoch = 0

    # ── State ────────────────────────────────────────────────────────────────────────────────

    @property
    def state(self) -> PersistedState:
        with self._lock:
            return self._state.model_copy(deep=True)

    def update(self, change: Callable[[PersistedState], PersistedState]) -> PersistedState:
        """Apply a change, persist it, and invalidate every cached result."""
        with self._lock:
            new = change(self._state.model_copy(deep=True))
            new = PersistedState.model_validate(new.model_dump()).normalized()
            self.store.save(new)
            self._state = new
            self.clear_cache()
            return new.model_copy(deep=True)

    # ── Cache ────────────────────────────────────────────────────────────────────────────────

    def clear_cache(self) -> int:
        with self._lock:
            cleared = len(self._cache)
            self._cache.clear()
            self._epoch += 1
            return cleared

    def cached(self, key: tuple[str, int]) -> object | None:
        with self._lock:
            value = self._cache.get(key)
            if value is not None:
                self._cache.move_to_end(key)
            return value

    def remember(self, key: tuple[str, int], value: object) -> None:
        with self._lock:
            self._cache[key] = value
            self._cache.move_to_end(key)
            while len(self._cache) > CACHE_SIZE:
                self._cache.popitem(last=False)

    # ── Resolution ───────────────────────────────────────────────────────────────────────────

    def _synthetic_sources(self, state: PersistedState) -> list[SourceState]:
        probes = self.synthetic.probe()
        preview = state.synthetic_preview
        out = []
        for category in DataCategory:
            probe = probes[category]
            status, reason = probe.status, probe.reason
            if probe.status in USABLE_STATUSES:
                if category in preview.disabled:
                    status, reason = SourceStatus.DISABLED, "synthetic_preview_off"
                elif category is DataCategory.MESSAGE_CONTENT and not preview.text_analytics:
                    status, reason = SourceStatus.DISABLED, "message_content_off"
                elif category is DataCategory.MESSAGE_CONTENT and (
                    DataCategory.MESSAGES in preview.disabled
                ):
                    status, reason = SourceStatus.DISABLED, "requires_messages"
            out.append(
                SourceState(
                    category=category,
                    status=status,
                    reason=reason,
                    permission=PermissionState.NOT_REQUIRED,
                    completeness=probe.completeness,
                    consented=True,
                    provider=self.synthetic.id,
                    simulated=category in preview.disabled
                    or category is DataCategory.MESSAGE_CONTENT,
                )
            )
        return out

    def _real_sources(self, state: PersistedState) -> list[SourceState]:
        out = []
        for category in DataCategory:
            provider = self.real_sources.get(category)
            consent = state.consent[category]
            condition = state.simulated_conditions[category]
            permission = (
                _CONDITION_PERMISSION[condition]
                if self.settings.simulate_permissions
                else PermissionState.NOT_DETERMINED
            )
            completeness = Completeness.UNKNOWN
            if provider is None:
                status, reason = SourceStatus.UNSUPPORTED, "no_provider"
            elif not consent.enabled:
                status, reason = SourceStatus.DISABLED, "consent_not_given"
            elif not consent_is_current(consent):
                status, reason = SourceStatus.DISABLED, "consent_outdated"
            elif category is DataCategory.MESSAGE_CONTENT and not consent_is_current(
                state.consent[DataCategory.MESSAGES]
            ):
                status, reason = SourceStatus.DISABLED, "requires_messages"
            elif permission is PermissionState.DENIED:
                status, reason = SourceStatus.PERMISSION_DENIED, "permission_denied"
            elif permission is PermissionState.NOT_DETERMINED:
                status, reason = SourceStatus.UNAVAILABLE, "permission_not_determined"
            elif self.settings.simulate_permissions and condition == "source_missing":
                status, reason = SourceStatus.UNAVAILABLE, "source_missing"
            elif self.settings.simulate_permissions and condition == "source_error":
                status, reason = SourceStatus.ERROR, "source_error"
            else:
                probe = provider.probe()[category]
                status, reason, completeness = probe.status, probe.reason, probe.completeness
            out.append(
                SourceState(
                    category=category,
                    status=status,
                    reason=reason,
                    permission=permission,
                    completeness=completeness,
                    consented=consent_is_current(consent),
                    provider=provider.id if provider else "none",
                    simulated=self.settings.simulate_permissions,
                )
            )
        return out

    def active(self) -> ActiveData:
        with self._lock:
            state = self._state.model_copy(deep=True)
            epoch = self._epoch
        if state.mode is DataMode.SYNTHETIC:
            sources = self._synthetic_sources(state)
        else:
            sources = self._real_sources(state)
        usable = frozenset(s.category for s in sources if s.status in USABLE_STATUSES)

        provider: DataProvider | None = None
        blocked: str | None = None
        if not usable:
            blocked = "no_usable_sources"
        elif state.mode is DataMode.SYNTHETIC:
            provider = self.synthetic
        elif not REAL_DATA_EXTRACTION_ENABLED:
            blocked = "phase_3_not_authorized"  # the gate holds even if a source claims data
        elif self.real_store is None:
            blocked = "real_store_missing"
        else:
            provider = self.real_store

        rules = {int(k): v for k, v in state.contact_rules.get(state.mode, {}).items()}
        fingerprint = provider.fingerprint() if provider else None
        key = json.dumps(
            {
                "mode": state.mode,
                "sources": [(s.category, s.status, s.reason) for s in sources],
                "provider": provider.id if provider else None,
                "fingerprint": fingerprint,
                "rules": sorted(rules.items()),
                "epoch": epoch,
            },
            sort_keys=True,
        )
        generation = hashlib.sha256(key.encode()).hexdigest()[:16]
        return ActiveData(
            mode=state.mode,
            sources=tuple(sources),
            usable=usable,
            provider=provider,
            blocked_reason=blocked,
            generation=generation,
            contact_rules=rules,
        )
