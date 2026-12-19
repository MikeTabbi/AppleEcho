"""Fictional building blocks for the synthetic dataset.

Names are invented first/last combinations and do not refer to anyone. Phone numbers are built
only in the 555-0100 to 555-0199 range reserved for fictional use, and email addresses only on the
reserved example.com/.org/.net domains (RFC 2606). Message text is generic small talk.
"""

FICTIONAL_NAMES: tuple[str, ...] = (
    "Avery Lindqvist", "Jonah Okafor", "Mira Castellanos", "Theo Nakamura", "Priya Raman",
    "Leo Brandt", "Sasha Ivanova", "Kai Moreno", "Noor Haddad", "Elliot Park",
    "Zara Mensah", "Felix Duarte", "Iris Calloway", "Mateo Ruiz", "Hana Sato",
    "Owen Whitlock", "Amara Nwosu", "Rafael Sousa", "Lena Fischer", "Dev Kapoor",
    "Clara Moreau", "Isaac Bellamy", "Yara Saleh", "Ruben Ortega", "Maya Thornton",
    "Soren Holm", "Ines Ferreira", "Jasper Quinn", "Talia Brooks", "Nico Albescu",
    "Freya Lund", "Omar Farouk", "Juniper Hale", "Marcus Ellery", "Esme Laurent",
    "Tomas Novak", "Ada Kowalski", "Rowan Ashby", "Lucia Bianchi", "Kenji Mori",
    "Bea Okonkwo", "Silas Varga", "Wren Gallagher", "Andre Dupont", "Nadia Petrov",
    "Cyrus Bahrami", "Maren Solberg", "Ezra Whitfield",
)  # fmt: skip

GROUP_NAMES: tuple[str, ...] = (
    "Weekend Crew", "Book Club Chaos", "Trail Mix Hikers", "Studio Night",
    "Sunday Dinner", "Fantasy League", "Roommates Forever",
)  # fmt: skip

AREA_CODES: tuple[str, ...] = ("202", "312", "415", "503", "617", "718", "917")

EMAIL_DOMAINS: tuple[str, ...] = ("example.com", "example.org", "example.net")

PHRASES: tuple[str, ...] = (
    "on my way", "running 5 min late", "did you see that?", "haha yes", "lol", "omg",
    "sounds good", "that's amazing", "call you later", "what time works?", "I'm in",
    "can't stop laughing", "send pics!", "dinner tonight?", "just landed", "miss you guys",
    "happy birthday!!", "good luck today", "you're the best", "wait what", "no way", "same",
    "on it", "brb", "this is so good", "tell me everything", "ok ok ok", "let's do it",
    "where are you?", "almost there", "coffee tomorrow?", "how did it go?", "proud of you",
    "that's hilarious", "I can't believe it", "thank you!!", "see you soon", "good night",
    "morning!", "agreed", "hahaha", "lmao", "100%", "you have to try this", "free this weekend?",
)  # fmt: skip

STORY_SENTENCES: tuple[str, ...] = (
    "So you won't believe what happened at the market this morning.",
    "Okay, long story, but the train stopped in the middle of nowhere for an hour.",
    "I finally finished that book and the ending changed how I see the whole first half.",
    "We tried the new place by the river and honestly the dessert alone was worth it.",
    "The hike was brutal at first but the view at the top made up for every step.",
    "My neighbor's cat has decided our balcony is its office now and I've accepted it.",
    "Remember that plan we made last summer? I think we should actually do it this time.",
    "Work was chaos today, but the team pulled it off and we celebrated with tacos.",
    "I've been learning to make bread and my kitchen is permanently covered in flour.",
    "The concert was even better than last time, they played the whole old album.",
)

ATTACHMENT_CAPTIONS: tuple[str, ...] = (
    "look at this view",
    "found it!",
    "us, apparently",
    "the menu",
    "new haircut",
    "proof",
)

EMOJI: tuple[str, ...] = (
    "😂", "❤️", "😭", "🔥", "🙌", "👀", "✨", "😊", "🥹", "💀",
    "🎉", "👍", "😅", "🙏", "🤔", "😍", "💯", "🫶", "😎", "🌙",
)  # fmt: skip
EMOJI_WEIGHTS: tuple[int, ...] = (10, 8, 6, 5, 4, 4, 4, 4, 3, 3, 3, 3, 3, 2, 2, 2, 2, 2, 1, 1)
