# Time

Time utilities in the browser, at [jokogames.com/time](https://jokogames.com/time), in English and French:

- **Clocks**: digital, hands, in words, rings or binary; times around the world; a meeting hour finder.
- **Alarms** and **timers**: repeated alarms with snooze, timers, stopwatch, pomodoro, countdowns. They
  ring on every page of the site as long as one of its tabs is open.
- **Calendar**: events by week, month or year, as a list or on a wheel; week numbers, French public
  holidays, moon phases; `.ics` export.
- **Timeline**: the moments and periods of a life, with dates as vague as "1998"; life in weeks; export
  and import.
- **Date maths**: gaps, working days, age, week number, Unix timestamps.

Everything works without an account and stays in the browser. Signed in with a Joko Games account, it
is also kept on the server and follows the player from one device to the next.

## Develop

```powershell
./run.ps1 -Debug   # the development server, on http://127.0.0.1:3000/time
./run.ps1          # the site as in production, without HTTPS
./run.ps1 -Test    # the tests
./run.ps1 -Check   # RuboCop, Brakeman and the audits of the CI
```

On Linux and macOS: `./run.sh --debug`, `./run.sh --test`... `-Help` lists the options. The tests of
the JavaScript calculations need Node: `npm test`.

Rails 8.1 and SQLite, JavaScript modules without a build step. Rails draws the pages' frame and texts
(`config/locales/`); each page has its module in `app/javascript/pages/`, on top of
`app/javascript/lib/`. `lib/store.js` keeps the visitor's things in localStorage and exchanges their
changes with `POST /time/sync` (`User#exchange`): the latest edit of each thing wins.

The site has a look of its own, in shades of grey, and loads nothing from the rest of jokogames.com:
pale by day, dark by night, with a landscape on the home page where the sun and the moon follow the
hour. All colours are at the top of `app/assets/stylesheets/application.css`.
Sign-in is OpenID Connect with jokogames.com, as the public client `time` (`JokoAccount`).

## Release

Pushing to `main` runs the checks and the tests. Pushing a `v*` tag also deploys to
jokogames.com/time (`deploy/deploy.sh`, which runs `deploy/remote.sh` on the server) and publishes a
GitHub release. One-time setup of the CI's deploy key and secrets: `bash deploy/setup-ci.sh`. The
client `time` must be in `config/oauth_clients.yml` of jokogames-com, deployed first.
