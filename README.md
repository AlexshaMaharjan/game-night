# Game Night

A phone-based party game app. Everyone opens one link, logs in with a name and PIN, and plays. The host controls all screens and scores.

- **Quiz and Guess the kid:** the host prepares questions, photos and answers. Players answer on their phones. Results appear when the timer ends, or earlier if the host ends it.
- **Questions answered aloud:** quiz questions can also use the buzzer. Phones show each player's rank, the viewer shows the three fastest, and the host gives the points.
- **Guess the song:** a buzzer on every phone. The host opens, locks or resets all of them at once. Naming the artist too gives a bonus.
- **Knockout games** (such as the sitting game): the host taps who is out. Points climb by themselves each round, and every number can be changed.
- **Finishing order** (such as write 1 to 100): the host taps people in the order they finish. First place gets the most, last place the least.
- **Any other game:** the host enters points by hand, per round, player or team.
- **Solo or teams, per game:** the host picks solo or teams for each game and lets the app make random, even teams, by number of teams or by people per team.
- **Fair stars:** points decide who is good in one game, then every game gives a limited number of stars. So one game with many questions, or one huge score, cannot decide the night. The host can change how much each game counts, correct any player, or switch to plain points.
- **Try-out and real game:** two separate sets of games, questions and points. The host switches between them under Games, and nothing is mixed or lost.
- **Correcting points:** the host can change or remove every single entry of a player, or reset some or all players, with undo.
- **Presenter mode:** the host sees the controls and a preview, while the viewer on the TV shows the game, the progress or the leaderboard.
- **Privacy:** phones show only a player's own points. The leaderboard appears on the viewer only when the host picks it.
- **PINs:** login names and PINs are stored where only hosts can read them, so the host can help someone who forgot theirs. Tell players not to reuse an important PIN.

The site is plain HTML and JavaScript with no build step. GitHub Pages hosts it. Firebase handles logins, live data and photos.

## Set up your own

1. Create a project at [console.firebase.google.com](https://console.firebase.google.com). The free plan is enough.
2. **Authentication > Sign-in method:** turn on Email/Password.
3. **Realtime Database:** create a database in locked mode. Paste `database.rules.json` into the Rules tab and publish.
4. **Project settings > Your apps:** add a web app and copy its values into `js/config.js`. They are meant to be public. The rules protect the data.
5. Push to GitHub, then choose **Settings > Pages > Deploy from a branch > main**.
6. Open the site yourself first, log in without a party code, and press **I'm the host**. The first person to do this becomes the host. Host passwords need at least 10 characters with letters and numbers. After that, choose **Host** on the start page to log in on any device.

Never commit photos, questions or answers. Add them in the app, where they are stored in Firebase.

## On the night

- Share the link or QR code from **Setup**.
- Keep the host screen open during a question. It ends the question and gives out the points.
- If a round went wrong, use **Don't count** or **Redo**. To repeat a whole game, use **Play again**.
- After a test round, use **Start a new game night** under Games or Setup.

## Test

`node --test tests/logic.test.mjs`

`node tests/balance.mjs [players] [nights]` plays thousands of made-up game nights and shows how much each game decides.

To run against the Firebase emulator, start `firebase emulators:start --project demo-gamenight` and `python3 -m http.server 8080`, then open `http://localhost:8080/?emu`.

Includes [Phosphor Icons](https://phosphoricons.com) (MIT), [htm/preact](https://github.com/developit/htm) (Apache-2.0) and [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT).
