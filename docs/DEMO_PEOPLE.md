# Demo people

While nobody else is there, ten made-up people make Friends and the World testable: Rahul, Imran, Daniel, Tenzin, Priya, Kavya, Maria, Elena, Grace and Mei.

```bash
./start.sh demo        # they come, and are there again after every start
./start.sh demo off    # they go, and every message with them
```

- **Friends.** Each has a whole profile: face, build, clothes, hello, interests, answers. Eight of ten likes are liked back within a minute; the others never are, so that can be seen too. They answer messages after a few seconds with ready-made sentences: no AI, nothing leaves the computer.
- **World.** Up to four at a time walk about, sit down, greet whoever comes near and wave back. Whoever writes on the square is answered by the one of them who stands nearest, with a ready-made sentence; among themselves they do not write. Others take their place after two to five minutes. With real people there they are fewer: one of the six places always stays free.
- **Company.** When somebody real is alone in a hangout or out in a car, one of them comes along after 5 to 10 seconds, or 30 to 45 while other real people are on the square, for those go first. They wave, answer what is written, and leave after two to five minutes.
- **They are marked.** Every name ends in "(demo)", and asked whether they are real they say no.
- **Invited friends** never meet them in Friends, only in the World, with the mark. So nobody writes to a person who does not exist without knowing it.
- **What they cannot do:** go somewhere together, talk live or be on video. That needs a second browser.

Code: `backend/app/demo.py`. They are known by the table `dating_demo`; removing takes only those.

## At home and in the car

Invited to your place from the chat, they answer and come, bring something small, have tea, play tic-tac-toe (not perfectly) and say yes to a selfie. Riding along, one of them may put on some music once, when nobody else has.
They do not answer in truth or dare.
