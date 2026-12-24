# My avatars

At the top of **Character**: whole avatars, to go back to with one click. Code: `frontend/src/avatars/panel.js`; `main.js` takes the avatar's state (`capture`) and shows a saved one (`show`).

- **Save this one** keeps the body, all character values, everything worn, a small picture, and with a photo its number, what was measured on it and whether the photo face was on. Click the name to change it. **Update** puts the present state into the chosen one. At most 24.
- They are kept in this browser (IndexedDB, `keep.js`), on this computer. Another browser does not have them. The photo itself stays where it was stored, in the backend's `storage/`.
- Showing one again does not measure the photo again. The Photo panel then shows that photo, with its Delete button.
- **Removing** a saved avatar asks first. When it was the last one with its photo, and that photo is not on the stage, the photo is deleted from the computer too.
- **Deleting a photo** in the Photo panel also takes its measurements and the pictures of the face out of the saved avatars; their clothes and hair stay.
- Switching away from a photo avatar that is not saved asks first.
