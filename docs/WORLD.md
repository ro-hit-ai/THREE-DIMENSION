# The World

A city square in the evening, with lit cafés all round, where people walk about as their avatars. Two who come near each other can agree to go somewhere together.

## Using it

1. Press **World** in the menu. You stand on the square, and the picture is nearly all of the page: at the left one line says who is here, at the right are the round buttons (**Hang out**, **Drive**, **Places**, and **Friends** with a profile), at the bottom is the line to write in. The line at the left opens the list with your name, who is there, *Don't approach me* and a short guide. Walk with the arrow keys or W A S D, or click or touch the ground. Drag to look round.
2. The two bright round buttons need nobody's yes: **Hang out** takes you to the rooftop, to whoever is there already, and **Drive** sets off in a car at once.
3. Everybody on the square sees under them what is going on now ("Asha: out for a drive, a seat is free") and gets there with one press, **Join** or **Hop in**. So nobody has to find the other one first.
4. Come near someone, touch them, or press **Go** beside their name, and suggest a place: the beach, the mountains, a car ride or, if both have a profile, a candlelit table. They say **Yes, let's go**, **Not now**, or
   suggest something else, which you answer in the same way. Walking on ends it, and the same two are not asked again for a minute.
5. To hang out makes you connected in Friends the moment you both go (not before: until then a yes can be taken back), and the Friends panel opens with the question
   cards and games (docs/DATING_DATE.md). On a walk nothing is kept: write, and it shows in a cloud beside your head and in the panel. **Talk** (your microphone) is under **More**.
   There are also stickers, voice messages (up to 30 seconds, played when one presses them), and **Selfie**: a picture of you both, taken only when both
   say yes. Each keeps it or throws it away on their own page. **Block** ends it and hides you from each other; **Back** goes to the square.

**Year.** The round **Year** button shows the same square and streets at night in 2026, 2010, 1990, 1950 or 1934: white LED lamps with hard glare,
orange sodium, two kinds of lamp and darker gaps, bulbs under shades, gas light that wavers. Each comes with a few lines about what a night out was
like then. Only you see it, and it is kept for your next visit; **As it is** goes back. `world/years.js` says what each year is, `world/yearsLook.js`
lays its lamps over the place, and `world.css` gives the picture the colour of its time.

**In the car: the driver's seat and the big screen.** On a ride, **Driver's seat** (**Front seat** for the one beside) puts the camera in
one's own seat, looking out through the windscreen: the driver sees the steering wheel and their hands on it, the other one beside them.
**Behind the car** goes back (`rideView.js` look). On the dashboard between the two stands a big 16:9 screen (`places/car.js` SCREEN).
**Screen** on the panel chooses what it shows (`carScreen.js`): **Map** (the way to the next stop, the car's front up), **Sea** (a calm sea
at the end of the day, drawn here), **Music** (the radio's beat) or **Your video**: a video chosen from this device, which plays in this
browser only and is never uploaded or sent. A video plays at its own size, a 4K one too where the device can play it; the shows drawn here
are 960 by 540, and are drawn anew only when there is something new to see (the map of a standing car: once a minute). What the screen shows is one's own: the other one in the car does not see it. The checks: `npm test -- carscreen`, and
`tools/render-car.mjs` (`car-test.html`, `.github/workflows/render-car.yml`), pictures on the branch `render-shots-car`.
A video plays in the car only: in a place it stops, and it goes on when one is back in the car. One hears either the video or the music, whichever was chosen last;
the picture goes on without its sound under the music, and the music goes on for the other one, whoever's video is heard.

**Coming in.** The room server says where you appear: at the edge of the square, looking at the fountain. Until it answers, or when it is off,
you stand at its first spot, six metres from the fountain (`lobby.js` `COMING_IN`), never in the fountain's middle; nobody else is seen then. The line at the top says "Coming in…" for the first eight seconds and "Just you here
for now" after that, so it never hangs on "Coming in…". The "studio is not answering" warning is a strip under the top bar that moves the page down
(`--stale` in `style.css`), so it never covers a panel.

**Places.** The quick way to get about: press it and type what you want ("the beach", "a car ride with Asha", "sit down", someone's name), or press a picture. Your avatar walks to a person, a seat or the
fountain by itself, also when the person walks on. For the beach, the mountains or a car ride you pick someone, and they are asked wherever they stand; for the beach, the mountains and the rooftop the group
hangouts there are shown too. Touching someone's avatar, or **Go** beside their name, opens it with that person. They can always say no, and are then not asked again by you for a minute. An invitation nobody
answers ends after 45 seconds. *Don't approach me* and *Mute* keep invitations away as well; whoever asked hears only that it does not work just now. People you were away with before are marked **met before**.

**Your friends are here too.** With a Friends profile there is **Friends** on the square: the same panel as from the menu, beside the square, so one goes on seeing it and is still seen. It says which of those one
is connected with stand on the square now; in a chat there is **Go to them** for those and **Call them over** (a message) for the others. Chats, new people and one's profile are all there. Accepting a hangout
in a chat, inviting to one, or changing the profile needs the stage, so then one leaves the square first. Walking about with somebody, the panel is closed. Whether a friend is in the World is only seen from the square itself.

**Getting out and back in.** **Get out** ends the ride for you only: the other one drives on, and on the square you see **Hop back in** for as long as they do (at most an hour). After a block there is no way back in.
What you type in the car shows in a cloud beside your head. No computer voice reads it aloud.

**A phone held sideways.** The walk's panel stands beside the two (in the car on the left, with the pad on the right), so nobody is hidden (`src/world/beside.js`).

**The car ride.** Press **Drive** on the square and you are off, alone and at once. The others see "Out for a drive, a seat is free" and can **Hop in**; with "Don't approach me" on, nobody sees the car.
Steer with the arrow keys (or W A S D), on a phone with the round pad. The ride goes from stop to stop, eight in a round: arrows of light lie on the road, a ring marks the stop, and the top line of the
panel says where to go now and how far it still is. At each stop the panel asks both the same question, to have something to talk about. A stop you miss stays the next one, and the arrows lead back to it.
Whoever drives into a kerb is turned along it.

**May I drive?** asks for the wheel: after a yes the car stops and the other one has it. **Get out** is there for both; whoever stays keeps the car and the count of stops, and somebody else can hop in.
On a phone the panel is small, so that the road, the car and both people can be seen: **Write** opens the line to type in, and stickers, voice messages, the selfie, Block and Report are under **More**.

**The map and the car that drives itself.** The small map in the corner shows the car and the way. Press it, or **Where to?**, and pick the beach, the mountains, the hotel's rooftop, the café, the dance club or **Home**: there one visits the other in their own flat (docs/MY_PLACE.md).
Whoever drives picks the car (Classic, Sport, Luxury, Off-road: our own shapes in `places/carModels.js`, no real maker's) and its paint under **Your car** (with somebody beside them it is under **More**; `world/paints.js`). While they choose, the panel shows only that, so the car is seen; **Done** closes it. Both see it, it stays when the wheel changes hands, and the browser remembers it.
The driver chooses **I'll drive** (the arrows lead there) or **Take us there**: the car then drives by itself, and touching the round pad, an arrow key or **I'll drive** gives the wheel back. **Show me round** drives through
the town without a goal. A passenger picks a place too; the driver is asked and says **Take us there** or **Not now**.

**Going in.** At the place both go in together while the car waits outside. There one can sit, play, take a selfie and talk as on a walk, with the same small panel on a phone. **Back to the car**, from either one, brings both
back. Whoever leaves with **To the square** (under **More**) leaves the other one there, and somebody who hops in then comes to the same place. When one sits down, the picture on a phone moves so that both stay in it.

**Something to do for two.** At the café there is **Have a coffee**: the other one says yes or not now, both choose a drink and sit down at a small table. **Take a sip** empties the cup, **Cheers** raises it, and when both do, the cups touch.
On the hotel's rooftop there is **Have dinner**: five dishes at a table with a candle, **Take a bite** (with a fork, chopsticks or the fingers, whatever goes with the dish) and **Cheers** with the glass.
**Music in the car.** The note on the panel opens four stations of our own, Evening drive, Jazz, Lo-fi and Desi beats, and Off. It starts Off. Both in the car hear the same, from the same moment, and either one may change it (`world/carMusic.js`, `radio.js`); the volume and **Not for me** are one's own. It gets quieter while somebody talks or a microphone is on, and is silent in a place and out of the car. Like the club's it is made from plain tones (`world/tones.js`).

At the club there is **Dance together**: a lively dance side by side; **Slow dance**, hand in hand, comes only when the other one says yes to it as well, with **Turn** and, for either one at once, **Apart**. Light and music go along (`world/danceMusic.js` makes the music from plain tones); **Music off** is for oneself only.
At the beach there is **Watch the sunset**: both sit down and in a little over a minute the sun goes into the sea and the stars come out. Meanwhile both see the same light question, to have something to talk about. **Get up**, from either one, ends it.
The rules are in `world/doing.js`, the words and questions in `doingWords.js`, table, cups and hands come together in `doingStage.js` (`places/doingView.js`, `places/dusk.js`, `avatar/hold.js`). Another thing to do starts with an entry in `THINGS`.

**Group hangouts.** **Hang out** joins the open one with the most people, or opens one on the rooftop for six. For another place, a topic (an interest) or a size from 3 to 10, start one yourself under **Places**.
Whoever joins leaves the square and stands with the others. As long as you are alone there you only see that others can join, and **Play a quiz while you wait**; with somebody there, the box to write to everyone,
**Games** and **Stickers**, and under **More** the rest: **Talk** (your microphone), a voice message, **Say it aloud** (your avatar speaks), **Sit** and your own face. Whoever started it can mute someone for everyone, or remove them; a removed person cannot come back. When they leave, whoever has
been there longest takes over. Anyone can mute someone for themselves, block and report. After a block the two no longer see, hear or read each other, and the others
notice nothing; if one of the two runs the hangout, the other one leaves it. A hangout with someone you blocked, or who blocked you, is not in your list.

**Your own face.** On a walk, a ride or a hangout press **🙂 My face**: your avatar then smiles, raises its brows and turns its head as you do in front of the camera. The picture stays on your
computer (docs/MIRROR_MODE.md).

**The menu.** On the square it works as everywhere: press Home or My avatar and you leave the square for it; Friends opens beside the square. **World**, pressed on the square, changes nothing; **Leave** leads to the first screen. Away with somebody the menu is dimmed until you go back.

**Writing on the square.** The line at the bottom writes to everyone there. The words stand in a cloud over the head of whoever wrote them, and the last three lines over the box for a quarter of a minute; the
speech bubble on the left opens the whole chat since one came (at most 60 lines). Three short beginnings help whoever does not know what to say. A line has at most 200 characters, and after five at once one a
second gets through. Whoever is blocked or muted is not read. The server passes a line on and keeps it nowhere; only a **Report** sends that person's last lines, and one's own, along.
Code: `world/squareChat.js`, `bubbles.js`, `lobby.js`; `lobby-say` in `backend/app/lobby.py`.

The signs (wave, smile, heart, laugh, dance) are behind the smiling face in that line, and are seen by everyone on the square.

**Sitting.** Click a couch or a bench, or press **Sit** near one: four of each stand round the square, two places on each. Your avatar walks there, turns round and sits; waving and talking go
on. **Stand**, or walking, gets it up. Someone sitting beside you counts as near, so you may both be asked as usual.

On a walk for two and in a group hangout there is a **Sit** button too: on the beach's loungers, the log behind the mountain fire and, for groups, the rooftop's sofas. Everyone sits down for themselves, and
the picture goes along. When all seats are taken the button is gone. In a hangout started from Friends one cannot sit yet.

**Keeping people away.** *Don't approach me*: you are never asked. *Mute*: their signs no longer reach you. *Block*: neither of you sees the other, also next time; they
are not told. Between two with a profile a block counts in both, whichever place it was made in. Mute, Block and Report are behind **⋯** beside a name. *Report*: from the list on the square, on a walk (for an hour after it
began) and on a hangout; read with `scripts/dating_reports.py` (docs/DATING_SAFETY.md). Your photo face is not shown on a walk, and nobody can record in the world.

**Pets.** Your pet walks beside you, and anyone near may stroke it (docs/PETS.md).

**Games.** Two on a walk play tic-tac-toe at a table, a group draws and guesses on a big board; quiz night, truth or dare and beach ball are for both (docs/GAMES.md).

## How it works

- `backend/app/lobby.py` has the rules; it runs in the room server (docs/ROOMS.md), one square per server, six people at once. Everything that protects people is decided there: who sees
  whom, who may be asked, how far one can move at a time, and that nobody says yes for the other one. Nothing is stored.
- When two agree, the server makes a room for exactly two, and both pages join it as they would any live room.
- `backend/app/lobby_dating.py` is what the lobby asks Friends: whether the key opens the profile, who blocked whom, the connection, a report. A page is given the other's profile id only when
  the two are connected or it blocks them. The key goes to one's own backend only: with another room server set in Live rooms, there are walks and no hangouts.
- `frontend/src/world/lobby.js` keeps what the server says and walks; `index.js` shows it. Our avatar stays in the middle of the stage and the square moves under it.
- `backend/app/groups.py` has the rules of group hangouts. A group is a live room that opens only with a ticket, which the square gives to those who may join; a dropped connection
  comes back with the same ticket within a minute. The server passes on nothing a muted person says or sends. Voices go from page to page, so there it tells every page whom not to play.
  Names in a group are those the server knows. Nothing is stored; people of a group can be reported for an hour after it ended.
- `frontend/src/world/groups.js` is the list and the panel. At most six avatars stand on the stage (four on a phone held upright), so an ordinary laptop keeps up: whoever talks comes up
  for the one who has been quiet longest (`rooms/group.js` pickFront). Everyone is heard and read.
- `frontend/src/world/ride.js` is the driving: whoever has the wheel moves the car and says eight times a second where it is and how many stops were reached; the other page checks that and follows.
  `rideView.js` puts it on the stage, `roads.js` says where a car may be and finds the way along the roads (`routeTo`), `stops.js` has the stops and the questions, `places/car.js` and
  `places/streets.js` are the car and the streets.
- `backend/app/cars.py` is who sits in which car: a room for two that opens only with a ticket. It never shows a car to someone who blocked, or was blocked by, the person in it. Nothing is stored.
  Several people can hop in one after the other, so the page keeps what was said apart: a report carries only the lines since the person it is about got in.
  Two with a profile are connected by a ride they agreed on, as by any hangout; it is shown here and not in Friends, so Block in the car blocks in Friends too.
- `frontend/src/world/travel.js` is "Places": what was typed is read in the page itself, by simple rules in English. An invitation (`lobby-invite`) is a meeting like any other on the server. `lobby-rejoin` lets someone back into a car: the server checks that they were in it, that exactly one person still is, and that neither blocked the other.
- **Friends on the square**: `lobby_dating.py` friends () says who is connected. Only between two who are does the server tell a profile's id (`friend`), so the page can find them in the Friends panel
  (`dating/people.js` square). It is looked up when somebody comes in. Blocking someone in the panel blocks them on the square as well.
- **Met before**: a browser keeps the server's tags of the people it was away with (`worldMet`, as `worldBlocked` for blocks) and says them on coming in; only that browser is told who it is. Blocking someone forgets them.
- `frontend/src/world/bubbles.js` are the clouds in the car: page elements over the picture, not part of the 3D scene. Whoever sits left has theirs on the left.
- `frontend/src/world/together.js` has the stickers, voice messages and the selfie. They go over the line for two that hangouts use; nothing is stored anywhere.
- `frontend/src/world/seats.js` has the seats and `lobby.py` the same table: the server says who sits where, so nobody takes a taken seat. A seat of someone who blocked you is not said to be
  taken, for that would give them away. `frontend/src/avatar/sit.js` is the pose.
- `frontend/src/places/sits.js` has the seats of the rooftop, the beach and the mountains, and where the others stand meanwhile; `world/sitting.js` says who sits where. There the pages settle it
  among themselves: if two take a seat at once, whoever came into the room first keeps it. While a ride (or anything else that uses `remote.ride`) has the stage, everyone gets up.
- Others come into view one after the other, each built a piece at a time (`avatar/inSteps.js`), their hair in a thread of its own (`avatar/hairAhead.js`), and are drawn once the graphics chip has them ready.
- `frontend/src/avatar/walk.js` is the walk: the pose follows from the distance gone. The foot that carries goes back in a straight line and rolls from heel to ball, so it hardly slides (2 to 8 cm a step). `MANNER` is what differs between a man and a woman.
- Blocks are kept in the browser that blocked, as a tag of the other browser. Someone who clears their browser's data, or uses another browser, comes back as someone new.

## Checked, and not

Checked: the rules (`backend/tests/test_lobby.py`, `test_lobby_dating.py`), our side (`frontend/test/world.test.js`), the walk (`frontend/test/walk.test.js`), and two real Chrome windows on one computer that
met, suggested places and went, one of them of phone size.

Measured on a laptop with integrated graphics (window 1366 x 768), six people walking: 60 pictures a second in both looks, 15 ms for one picture; alone on the square 10 ms.
Before far avatars were drawn more simply (docs/CARTOON_LOOK.md), the stylized look came to 26 with six.

Group hangouts: the rules (`backend/tests/test_groups.py`), the page (`frontend/test/groups.test.js`), and three real Chrome windows on one computer, one of phone size: writing, stickers, a voice
message, mute, remove, block, report and leaving. How ten look was checked with stand-in avatars. Not checked: ten real people, whose voices each go to nine others.

Not checked: two real computers, a real phone, more than two real people at once.

A block made in Friends is taken back in Friends; one made on the square is taken back on the square.

## The glass phone

When a friend writes while one walks about on the square, a thin glass phone lights up, held up in our avatar’s hand, with the message beside it: *Later* or *Open*. The round button *Friends* opens it too: all friends with
their last line, and each chat to read and answer without leaving the square; *All of Friends* leads to the whole page. Messages are the ones of Friends (`dating/people.js` `talks`, `read`, `write`), nothing new on the server.

`src/phone/messages.js` says what is shown in one line and for whom it rings (once for each new message); `src/phone/index.js` is the pane; the phone in the hand is the story's (`story/holo/phone.js`), loaded when it is first needed.
On the square one looks for new messages every 9 seconds, in an open chat every 4. An invitation is told in words and answered in Friends. It is put away when somebody asks us something, on a ride and in a group; in a seat only the
pane is there. The others do not see the phone in our hand yet. There is no ringing sound.
