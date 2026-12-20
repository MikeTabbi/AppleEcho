/** Plain-language reasons for the API's stable source codes (docs/DATA_ACCESS.md). */
export const REASON_TEXT: Record<string, string> = {
  scope: 'Included',
  synthetic: 'Generated, fictional records',
  consent_not_given: 'You have not enabled this source in AppleEcho',
  consent_outdated: 'The explanation changed since you agreed. Review it again to re-enable',
  requires_messages: 'Needs Messages enabled first',
  permission_denied: 'macOS refused access (simulated)',
  permission_not_determined: 'macOS has not been asked (simulated)',
  source_missing: 'The database was not found on this Mac (simulated)',
  source_error: 'The database could not be read (simulated)',
  synthetic_preview_off: 'Turned off in the synthetic preview',
  message_content_off: 'Message-content analytics is off',
  no_provider: 'No provider exists for this source',
  not_implemented: 'The reader for this source arrives in Phase 3',
  phase_3_not_authorized: 'Reading Apple data is not enabled in this build',
  dataset_missing: 'Run `make synth` to generate the synthetic dataset',
}

export const reasonText = (code: string) => REASON_TEXT[code] ?? code.replaceAll('_', ' ')
