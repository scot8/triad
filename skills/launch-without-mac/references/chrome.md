# Working in Chrome for the person

Only for what has no API. Prefer the scripts for everything else: they are faster and do not break when a page changes.

## Before you start
- Load the Claude in Chrome tools in one go and open a new tab. Leave the person's own tabs alone.
- Not connected? Tell them: install the "Claude" extension from the Chrome Web Store, sign in there with the same account, then start Claude Code with `claude --chrome` or type `/chrome`. If they do not want to, switch to `manual.md`.
- Open the page, look at it, then act. Labels change: go by what is on the screen, not by this file.

## What stays with the person
Open the right page. Already signed in? Go on. If not, say the one thing to do and wait for "done".

- Signing in, passwords, codes sent to the phone, "I am not a robot".
- Paying, and accepting terms or agreements.
- Typing or pasting any key.

## What you do after a yes
Everything else: giving access to a repository, making and downloading the Apple key, making the app record, adding testers, switching on a capability. Ask one short question that names the thing ("May I give Codemagic access to this app?"), then do all its clicks and say when it is done. Do not hand the person a list of clicks. A new thing needs a new yes.

## Pages

| Need | Address | Do |
|---|---|---|
| Codemagic account | `codemagic.io/signup` | **person** signs in with GitHub. You allow this repository only, after a yes |
| Codemagic token | `codemagic.io/apps`, then the account settings link at the bottom left | Press its copy button after a yes, then `keys.mjs token` reads the clipboard. No picture and no page text here: the token must not get into the chat. No copy button? The **person** copies it, and pastes it nowhere |
| Codemagic may see the repository | `github.com/settings/installations` > Codemagic CI/CD > Configure | After a yes: under "Only select repositories" add this one, keep the others, Save. Password: **person** |
| Add the app (if the script could not) | `codemagic.io/apps` > Add application | GitHub, the repository, the project type |
| GitHub sign-in for the scripts | the terminal, not Chrome | You start `gh auth login ... --web`, the **person** types the code it shows |
| What is left at GitHub | `github.com/settings/billing` | Read "Compute" under Actions |
| Apple API key | `appstoreconnect.apple.com/access/integrations/api` | You make and download it after a yes, and read the Issuer ID and Key ID. Never open the file |
| App record | `appstoreconnect.apple.com/apps` > + > New App | You fill in the form, show the values, and press Create after a yes |
| Testers | the app > TestFlight > Internal Testing > + | You make the group and add the person after a yes |
| Switch on a capability | `developer.apple.com/account/resources/identifiers/list` > the app id | Tick what the app uses, Save after a yes |

## App record
Platforms iOS, name, primary language, the bundle id from the list, SKU like `myapp-001`, Full Access.
- The bundle id is not in the list: run `apple.mjs register`, then load the page again.
- The name is taken: add a few words, like "Name: What It Does". Avoid names close to Apple's own apps.
- The lists for language and bundle id ignore a value that is set directly: click the list, type the first letters, press Enter. Look at a picture before you press Create.
- "User access settings could not be saved" after creating: harmless, the app is there.

## If a page fights back
After two tries on the same button, stop. Tell the person exactly what to press. Never guess on a page that pays, deletes, submits or publishes.
