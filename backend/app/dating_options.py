"""The fixed lists behind a Friends profile (docs/DATING_PROFILES.md): the questions and their answers, interests, languages, cities.

Fixed lists rather than free text, so two profiles can be compared answer by answer when matching is built (a later step). The page reads
them from GET /api/dating/options, so they live here only. Ids are stored in the database: never rename or reuse one; add new ones instead.
No list here describes how a person looks.
"""

from __future__ import annotations

GENDERS = {"woman": "Woman", "man": "Man", "nonbinary": "Non-binary"}
INTENTS = {"serious": "A close, lasting friendship", "casual": "Casual hangouts", "friends_first": "New friends first"}
# How much an answer matters, and its weight in the fit score of the plan (w in {0, 1, 10, 50}); a dealbreaker is a hard filter, not a weight.
IMPORTANCE = {"not_at_all": "Not at all", "a_little": "A little", "somewhat": "Somewhat", "very": "Very", "dealbreaker": "Dealbreaker"}
IMPORTANCE_WEIGHT = {"not_at_all": 0, "a_little": 1, "somewhat": 10, "very": 50, "dealbreaker": 50}

MIN_AGE, MAX_AGE = 18, 99
MIN_ANSWERS = 3  # of the five in ASKED; each is one tap
# Why someone is reported (dating_reports.py); the ids are stored
REPORT_REASONS = {"rude": "Rude or insulting", "sexual": "Sexual talk or gestures I did not want", "threat": "Threats or pressure", "unsafe": "I felt unsafe", "minor": "Seems to be under 18",
                  "fake": "Not who they say they are", "money": "Asks for money or sells something", "other": "Something else"}
MAX_INTERESTS = 15
MAX_LANGUAGES = 8
MAX_TRAVEL_KM = 1000
MAX_INTRO = 160  # characters the avatar says on the card: about ten seconds

LANGUAGES = {
    "en": "English", "hi": "Hindi", "te": "Telugu", "ta": "Tamil", "kn": "Kannada", "ml": "Malayalam", "mr": "Marathi", "bn": "Bengali",
    "gu": "Gujarati", "pa": "Punjabi", "ur": "Urdu", "or": "Odia", "as": "Assamese", "kok": "Konkani", "sa": "Sanskrit", "ne": "Nepali",
    "fr": "French", "de": "German", "es": "Spanish", "ar": "Arabic", "zh": "Chinese", "ja": "Japanese",
}

# City centres, rounded to about a kilometre. A profile keeps only the city; its rough place comes from here. Anywhere else: no place, so
# distance is not used for that person.
CITIES = {
    "Hyderabad": (17.39, 78.49), "Secunderabad": (17.44, 78.50), "Warangal": (17.97, 79.59), "Vijayawada": (16.51, 80.65),
    "Visakhapatnam": (17.69, 83.22), "Tirupati": (13.63, 79.42), "Bengaluru": (12.97, 77.59), "Mysuru": (12.30, 76.64),
    "Chennai": (13.08, 80.27), "Coimbatore": (11.02, 76.96), "Madurai": (9.93, 78.12), "Kochi": (9.93, 76.27),
    "Thiruvananthapuram": (8.52, 76.94), "Mumbai": (19.08, 72.88), "Pune": (18.52, 73.86), "Nagpur": (21.15, 79.09),
    "Goa": (15.50, 73.83), "Ahmedabad": (23.02, 72.57), "Surat": (21.17, 72.83), "Delhi": (28.61, 77.21), "Gurugram": (28.46, 77.03),
    "Noida": (28.54, 77.39), "Jaipur": (26.91, 75.79), "Chandigarh": (30.73, 76.78), "Lucknow": (26.85, 80.95), "Kolkata": (22.57, 88.36),
    "Bhubaneswar": (20.30, 85.82), "Guwahati": (26.14, 91.74), "Indore": (22.72, 75.86), "Bhopal": (23.26, 77.41),
}

INTERESTS = {
    "music": "Music", "live_music": "Live music", "singing": "Singing", "dancing": "Dancing", "movies": "Movies", "tv_series": "TV series",
    "anime": "Anime", "theatre": "Theatre", "reading": "Reading", "writing": "Writing", "poetry": "Poetry", "photography": "Photography",
    "painting": "Painting and drawing", "crafts": "Crafts", "design": "Design", "fashion": "Fashion", "cooking": "Cooking", "baking": "Baking",
    "street_food": "Street food", "coffee": "Coffee", "tea": "Tea", "travel": "Travel", "road_trips": "Road trips", "trekking": "Trekking",
    "camping": "Camping", "beaches": "Beaches", "cricket": "Cricket", "football": "Football", "badminton": "Badminton", "tennis": "Tennis",
    "running": "Running", "cycling": "Cycling", "gym": "Gym", "yoga": "Yoga", "meditation": "Meditation", "swimming": "Swimming",
    "martial_arts": "Martial arts", "video_games": "Video games", "board_games": "Board games", "chess": "Chess", "tech": "Technology",
    "coding": "Coding", "science": "Science", "space": "Space", "history": "History", "languages": "Learning languages",
    "volunteering": "Volunteering", "animals": "Animals", "gardening": "Gardening", "cars": "Cars", "bikes": "Motorbikes",
    "startups": "Startups", "investing": "Investing", "spirituality": "Spirituality", "comedy": "Stand-up comedy", "podcasts": "Podcasts",
    "nature": "Nature", "festivals": "Festivals", "museums": "Museums", "karaoke": "Karaoke",
}


def _q(qid: str, text: str, *answers: tuple[str, str]) -> dict:
    return {"id": qid, "text": text, "answers": [{"id": a, "label": label} for a, label in answers]}


# Values and lifestyle. Each is answered on its fixed list; the person also says which answers they accept from a friend, and how much it matters.
QUESTIONS = [
    _q("children", "Do you want children some day?", ("yes", "Yes"), ("no", "No"), ("maybe", "Not sure yet"), ("have", "I already have children")),
    _q("marriage", "How do you feel about marriage?", ("soon", "I want to marry in the next few years"), ("someday", "Some day"),
       ("not_for_me", "It is not for me"), ("unsure", "Not sure")),
    _q("drinking", "Do you drink alcohol?", ("never", "Never"), ("socially", "Socially"), ("often", "Often")),
    _q("smoking", "Do you smoke?", ("never", "Never"), ("sometimes", "Sometimes"), ("regularly", "Regularly"), ("quitting", "I am quitting")),
    _q("diet", "What do you eat?", ("vegetarian", "Vegetarian"), ("eggetarian", "Vegetarian with eggs"), ("vegan", "Vegan"),
       ("non_vegetarian", "Non-vegetarian"), ("jain", "Jain")),
    _q("exercise", "How often do you exercise?", ("daily", "Almost every day"), ("weekly", "A few times a week"), ("rarely", "Rarely"), ("never", "Never")),
    _q("family_time", "How much time do you like to spend with your family?", ("lots", "A lot, every week"), ("some", "Now and then"), ("little", "Not much")),
    _q("living_family", "After marriage or moving in, where would you like to live?", ("with_parents", "With my parents"), ("near_parents", "Near my parents"),
       ("own_place", "In our own place, anywhere"), ("open", "Open to anything")),
    _q("relocate", "Would you move to another city for someone close to you?", ("yes", "Yes"), ("maybe", "Maybe"), ("no", "No")),
    _q("career", "Where is your career right now?", ("top", "It comes first for now"), ("balanced", "Balanced with the rest of my life"),
       ("relaxed", "I keep work light")),
    _q("money", "With money, are you more of a saver or a spender?", ("saver", "A saver"), ("balanced", "In between"), ("spender", "A spender")),
    _q("split_costs", "When you go out together, who should pay?", ("split", "Split it"), ("take_turns", "Take turns"), ("inviter", "Whoever invited"), ("no_view", "No strong view")),
    _q("chores", "How should people who live together share housework?", ("equal", "Equally"), ("by_time", "By who has more time"), ("help", "We hire help where we can")),
    _q("weekend", "Your ideal weekend?", ("out", "Out with friends"), ("home", "At home, quiet"), ("outdoors", "Outdoors"), ("mix", "A bit of everything")),
    _q("social", "How social are you?", ("introvert", "Quiet, a few close friends"), ("ambivert", "In between"), ("extrovert", "I love big groups")),
    _q("pets", "How do you feel about pets?", ("have", "I have pets"), ("want", "I want pets"), ("fine", "Fine with them"), ("no", "I would rather not")),
    _q("tidiness", "How tidy is your home?", ("spotless", "Spotless"), ("tidy", "Mostly tidy"), ("relaxed", "Relaxed about mess")),
    _q("sleep", "Are you a morning or a night person?", ("morning", "Morning"), ("night", "Night"), ("either", "Either")),
    _q("texting", "How often do you like to talk or text with friends?", ("all_day", "Through the day"), ("daily", "Once or twice a day"),
       ("few_days", "Every few days")),
    _q("conflict", "When you disagree, you would rather:", ("talk_now", "Talk it out right away"), ("cool_off", "Cool off, then talk"),
       ("let_go", "Let small things go")),
    _q("alone_time", "How much time alone do you need?", ("lots", "A lot"), ("some", "Some"), ("little", "Very little")),
    _q("traditions", "How much do family traditions and festivals matter to you?", ("very", "A lot"), ("some", "Some"), ("little", "Not much")),
    _q("planning", "Do you like plans or surprises?", ("plans", "Plans"), ("surprises", "Surprises"), ("both", "Both")),
    _q("travel_style", "How do you like to travel?", ("often", "As often as I can"), ("sometimes", "Once or twice a year"), ("rarely", "I rarely travel")),
    _q("social_media", "Would you post about your friends on social media?", ("yes", "Yes, happily"), ("sometimes", "Now and then"), ("private", "I keep it private")),
    _q("phone", "Phones at the dinner table?", ("fine", "Fine"), ("sometimes", "Only if needed"), ("never", "Never")),
    _q("punctuality", "How do you feel about being on time?", ("always", "I am always on time"), ("roughly", "Roughly on time"),
       ("relaxed", "A bit late is fine")),
    _q("friends_gender", "Is it fine for close friends to be of any gender?", ("yes", "Yes"), ("depends", "Depends"), ("no", "No")),
    _q("politics_talk", "Do you enjoy talking about politics and the news?", ("love", "I love it"), ("sometimes", "Sometimes"), ("avoid", "I avoid it")),
    _q("humour", "Which humour is yours?", ("silly", "Silly"), ("dry", "Dry"), ("dark", "Dark"), ("wordplay", "Wordplay"), ("all", "All of it")),
]

# Sensitive fields. Off by default: a profile holds one only when the person turns it on, and then only the answer they chose. They work like the
# questions (an answer, the answers they accept, how much it matters). Never asked for: caste, health, income, anything about looks.
SENSITIVE = [
    _q("religion", "Your religion", ("hindu", "Hindu"), ("muslim", "Muslim"), ("christian", "Christian"), ("sikh", "Sikh"), ("buddhist", "Buddhist"),
       ("jain", "Jain"), ("parsi", "Parsi"), ("jewish", "Jewish"), ("spiritual", "Spiritual, no religion"), ("none", "No religion"),
       ("other", "Another religion")),
    _q("politics", "Your political views", ("left", "Left"), ("centre", "Centre"), ("right", "Right"), ("not_political", "Not political"),
       ("other", "Something else")),
]

QUESTION_IDS = {q["id"]: q for q in QUESTIONS}
# What the page asks, in this order: five light ones, one tap each. The rest of QUESTIONS was asked before 26 December 2026 (thirty were far too many, and children, marriage or
# housework are not what one asks a new friend): saved answers to them stay valid, but are no longer asked, shown or counted.
ASKED = ("weekend", "social", "humour", "sleep", "planning")
SENSITIVE_IDS = {q["id"]: q for q in SENSITIVE}


def options() -> dict:
    """Everything the profile screens show, in their order."""
    pairs = lambda d: [{"id": k, "label": v} for k, v in d.items()]  # noqa: E731
    return {
        "genders": pairs(GENDERS), "intents": pairs(INTENTS), "importance": pairs(IMPORTANCE), "languages": pairs(LANGUAGES),
        "interests": pairs(INTERESTS), "cities": sorted(CITIES), "questions": [QUESTION_IDS[q] for q in ASKED], "sensitive": SENSITIVE,
        "report_reasons": pairs(REPORT_REASONS),
        "limits": {"min_age": MIN_AGE, "max_age": MAX_AGE, "min_answers": MIN_ANSWERS, "max_answers": len(ASKED),
                   "max_interests": MAX_INTERESTS, "max_languages": MAX_LANGUAGES, "max_travel_km": MAX_TRAVEL_KM, "max_intro": MAX_INTRO},
    }
