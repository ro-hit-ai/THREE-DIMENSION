// The page for invited friends on other computers (docs/FRIENDS_ONLINE.md): the same page, built with `npm run build:friends`. There the backend has only
// Dating, the voices, the live rooms and one address that measures a photo, so what needs more is left out (friends.css), and nothing is said to stay on "this computer".

export const FRIENDS = typeof __FRIENDS__ !== 'undefined' && __FRIENDS__; // set by vite.config.js
/** Seconds between looks whether the backend is there: a free public address carries only so many requests a month. */
export const HEALTH_SECONDS = FRIENDS ? 60 : 5;

/** What is agreed to when signing up. */
export const consentText = (friends = FRIENDS) => (friends
  ? 'I agree that my profile, answers and messages are stored on the computer of the friend who invited me, for the friends test. That friend can read them, and also what a report holds: its note and the last messages. They also see when I was last on this page. What I write and what my avatar says out loud passes through ngrok, the service that carries this address. I can delete my profile here at any time; reports stay until that friend deletes them.'
  : 'I agree that my profile and answers are stored on this computer for the friends test. I can delete them here at any time.');
/** In the explanation of Friends: where what one fills in goes. */
export const keptWhere = (friends = FRIENDS) => (friends ? 'What you fill in and write goes over the internet to the computer of the friend who invited you, and is kept there.' : 'It is kept on this computer only, for testing with friends; nothing goes online.');
export const storedOn = (friends = FRIENDS) => (friends ? 'the computer of the friend who invited you' : 'this computer');
