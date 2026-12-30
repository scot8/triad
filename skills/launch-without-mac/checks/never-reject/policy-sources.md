# Official Apple sources — always fetch live

The bundled markdown in this skill is a working memory, not the law. Apple
revises the App Review Guidelines several times a year and posts SDK, age-rating,
and regional deadlines on Developer News. **Live pages win every conflict.**

## Required every session

Fetch these before applying any guideline, writing a gated feature, or saying
the app is ready to submit.

| Page | URL | Why |
|---|---|---|
| App Review Guidelines | https://developer.apple.com/app-store/review/guidelines/ | The numbered rules App Review cites. Note the **Last Updated** date. |
| Apple Developer News | https://developer.apple.com/news/ | Guideline revisions, storefront payment changes, age ratings, regional laws. |
| Upcoming Requirements | https://developer.apple.com/news/upcoming-requirements/ | Hard upload gates: SDK/Xcode floor, age-rating questionnaire, trader status. |

Run:

```bash
python3 $SKILL_DIR/scripts/fetch_latest_policies.py
```

Snapshots land in `$SKILL_DIR/.cache/policy/`.
Read `index.json` first, then the `.txt` snapshot for any topic you are about to
enforce. If a required source fails, WebFetch the same URL. Do not proceed on
memory.

## Fetch when the feature touches that area

| Topic | URL |
|---|---|
| Common review issues / 2.1 | https://developer.apple.com/distribute/app-review/ |
| Privacy manifests + required-reason APIs | https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api.md |
| Required-reason reason codes | https://developer.apple.com/documentation/technotes/tn3183-adding-required-reason-api-entries-to-your-privacy-manifest |
| Invalid-manifest debugging | https://developer.apple.com/documentation/technotes/tn3181-debugging-invalid-privacy-manifest |
| Listed third-party SDKs | https://developer.apple.com/support/third-party-SDK-requirements/ |
| App Privacy nutrition labels | https://developer.apple.com/app-store/app-privacy-details/ |
| Tracking / ATT definition | https://developer.apple.com/app-store/user-privacy-and-data-use/ |
| Account deletion | https://developer.apple.com/support/offering-account-deletion-in-your-app |
| Screenshot specifications | https://developer.apple.com/help/app-store-connect/reference/screenshot-specifications |
| App preview specifications | https://developer.apple.com/help/app-store-connect/reference/app-preview-specifications |
| Age ratings | https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating/ |
| EU business terms / alternative payments | https://developer.apple.com/support/apps-in-the-eu/ |
| EU DSA trader status | https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements |
| Japan distribution | https://developer.apple.com/support/app-distribution-in-japan/ |
| Accessibility Nutrition Labels | https://developer.apple.com/help/app-store-connect/manage-app-accessibility/overview-of-accessibility-nutrition-labels/ |
| Expedite / appeal | https://developer.apple.com/contact/app-store/ |

## What to extract from each refresh

From the **guidelines** snapshot:

- The **Last Updated** date. State it to the user when you run a gate or cite a
  rule that recently moved (payments, AI disclosure, age ratings, login).
- The exact current text of any guideline you are about to apply, especially
  3.1.1 / 3.1.1(a) / 3.1.3 (payments and storefront carve-outs), 5.1.1(v)
  (account deletion), 5.1.2(i) (tracking and third-party AI), 4.3, 4.7, and 4.8.
- Deleted clauses. If the live page no longer contains a number the skill
  mentions, **do not enforce that number**.

From **News** and **Upcoming Requirements**:

- Any item dated after the skill's bundled references that changes SDK/Xcode
  floors, age-rating questionnaires, trader/DSA status, external-purchase
  entitlements, or Kids/AI rules.
- Deadlines that block uploads ("starting [date], apps must…"). These override
  any SDK version written in `privacy-and-technical.md`.

## Conflict rule

1. Live official Apple page for that topic.
2. This session's snapshots in `.cache/policy/`.
3. Bundled skill markdown.

If (1) or (2) disagrees with (3), follow Apple, tell the user the live rule and
the Last Updated date, and do **not** silently keep the bundled wording.
