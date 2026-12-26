# Running the tests

    cd frontend
    npm test                      all of them, about a minute
    npm test -- hair              only the files with "hair" in their name; several words are possible

- **While working:** only the files that belong to what is being changed.
- **Before a merge into `main`:** all of them, once, on the exact commit that is merged. Whoever merges runs them; nobody runs them again on a commit that has passed.
- **After a merge, on the laptop:** no full run. Start the app and look at what changed.
- **Only pictures, texts or docs changed:** the build and a look at the page are enough, plus the test files that name them.
- **Backend changed:** the backend's tests too (`backend/`, `python -m pytest`); not for a change in `frontend/` alone.

Always through `npm test`, not `node --test`: it gives each file at most 1.5 GB for its lists and objects and each test two minutes. On 26 December 2026 a test in
unfinished work grew to about 15 GB and took the laptop down twice, with the app and the friends' page on it. The limit does not count the memory of typed arrays.

The slowest files build whole heads of hair (`hair.test.js`). A test that only looks at a head uses `hair(style)`, which builds each style once.
