# Contributing to Sparmate

Thanks for helping. This guide is short on purpose.

## Set up

```sh
npm run setup
```

`npm run setup` installs the packages with `npm ci`, which also sets up the git hooks (see "Git hooks" below). It then checks for `clang++` and offers the Claude sign-in and the optional Kokoro voice. You need Node.js 22.12 or newer. `npm install` also works if you only want the packages.

Native setup is for macOS. On Linux and Windows, run the app through the container route in the README. To run the tests on Linux, install `clang`, `libc++-dev`, `libc++abi-dev`, the clang sanitizer runtime (`libclang-rt-<version>-dev`) and `bubblewrap`.

## Scripts

| Script                 | What it does                                       |
| ---------------------- | -------------------------------------------------- |
| `npm test`             | Runs the unit tests.                               |
| `npm run typecheck`    | Checks types with `tsc`.                           |
| `npm run lint`         | Runs ESLint. Warnings are allowed, errors are not. |
| `npm run lint:fix`     | Runs ESLint and fixes what it can.                 |
| `npm run format`       | Formats the code with Prettier.                    |
| `npm run format:check` | Checks the formatting without changing files.      |
| `npm run verify`       | Runs all checks, in two parallel phases.           |
| `npm run build`        | Builds the web app.                                |
| `npm run dev`          | Starts the app with hot reload.                    |

`npm run verify` runs typecheck, lint, format check, tests, `vite build`, the fake-agent end-to-end round and the layout and scroll check. The first four run together. When they pass, the last three run together. Each step's output prints whole, in step order, and a failure names every step that failed. The two end-to-end scripts each get their own free port. The layout check and the other browser scripts drive Google Chrome, so Chrome must be installed. Set `CHROME_PATH` when it is not in the usual place. Set `VERIFY_SERIAL=1` to run the steps one by one on a busy machine.

A pull request must pass typecheck, lint, format check and tests. CI runs the same four scripts.

## Working in parallel

Several people or agents can work on this repo at once. These rules keep them apart.

- One task is one git worktree and one branch. Never share a checkout between two agents or people. Never switch branches in a checkout that someone else uses.
- Make a worktree like this, then install in it:

  ```sh
  git worktree add ../sparmate-<topic> -b <type>/<topic> main
  cd ../sparmate-<topic>
  npm ci
  ```

- The main checkout stays on `main` and only receives merges. Nobody commits code to `main` directly.
- Every code change lands through a pull request, squash-merged. After a merge, other open branches rebase on `main` before they merge.
- A docs-only change (Markdown files only) is the exception. Commit it straight on `main` and push. It needs no worktree, no pull request and no `npm run verify`. Run `npx prettier --check` on the changed files and the privacy scan first.
- Run `npm run verify` before you open or update a pull request. While CI is not running, paste the result in the pull request body.
- A worktree has no `.env`. For a manual run, set `DATA_DIR` to a scratch folder, so the app does not create or change a real data folder.
- The end-to-end scripts pick a free port from 4750 to 4799 when `PORT` is unset. Do not use the app's default port 4747 for tests, because someone may be using the app.

## Commit messages

Commits follow [Conventional Commits](https://www.conventionalcommits.org/):

```text
type(scope): subject
```

- The type is one of `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `build`, `ci` or `chore`.
- The scope is optional. Use the area you changed, for example `runner`, `web` or `engine`.
- The subject is lower case, in the imperative mood, and has no final full stop.
- The whole first line is at most 72 characters.
- Add a body when the reason for the change is not obvious. Explain why, not what.

Examples:

```text
feat(web): show the target level on the debrief
fix(runner): stop a program that keeps forking
docs: explain the study folder layout
test(engine): cover a resume after a model error
```

## Git hooks

[Husky](https://typicode.github.io/husky/) installs two hooks when you run `npm install`.

- `pre-commit` runs `lint-staged`. It fixes your staged files with ESLint and Prettier, so a commit never adds badly formatted code.
- `commit-msg` runs `commitlint` and rejects a message that does not follow the rules above.

The formatting commit is listed in `.git-blame-ignore-revs`. To hide it in `git blame`, run `git config blame.ignoreRevsFile .git-blame-ignore-revs` once.

## Continuous integration

GitHub Actions runs on every push to `main` and on every pull request.

- The `check` job runs on Ubuntu and macOS. It runs `npm ci`, `npm run typecheck`, `npm run lint`, `npm run format:check` and `npm test`. On Ubuntu it first installs clang, libc++, the sanitizer runtime and `bubblewrap`, so the sandboxed C++ runner tests run there too.
- The `commitlint` job runs on pull requests only. It checks every commit message in the pull request.

Run the same scripts locally before you push.

## Work without a model

Set `SPARMATE_FAKE_AGENT=1` and the app replaces every model call with a scripted fake interviewer, judge and coach. Use it for interface and engine work.

```sh
SPARMATE_FAKE_AGENT=1 npm start
```

The end-to-end scripts in `scripts/e2e/` that run in fake mode need no model, for example `ws-fake-round.mjs` and `ws-fake-pause.mjs`. Use a port other than `4747` so you do not clash with a running app. `scripts/e2e/real-round.mjs` calls a real model, so run it only when you need it.

## Add a problem brief

1. Copy a brief from `content/problems/hld/` or `content/problems/lld/` and edit it. The file name must match the `id` in its frontmatter.
2. Give it an `order` that no other problem of its round type has. It sets the place of the problem among the new ones. Set `tracker` to `null`.
3. Run `npx tsx scripts/check-problems.ts`. It must print `ok` for your file. Among other things it checks that every step read from the brief gets at least two checklist items: a system design brief needs two or more "Walk one ..." lines in "Reference design".

The README section "Problems" lists what a brief holds.

## Comments

Comments explain why, not what. Add one only for a non-obvious intent, a constraint, an ordering or security concern, or the reason for a decision. If the code already says it, leave the comment out. Keep a comment to one tight line when you can. Update or delete a comment that your change makes wrong.

Do not put task names, review notes or other process traces in code or comments.

## Privacy

Do not commit personal data: no email addresses, no employer names, no home-folder paths. Run `npx tsx scripts/privacy-scan.ts` before you open a pull request.
