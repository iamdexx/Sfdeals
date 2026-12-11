# Spec: Probate / estate index — other California counties

> **Code Engineer: thumbs down for build. Kept as a record of what's blocked. Paid or legal decision for Deaven.**

Status: **ALL BLOCKED** (account, payment, or bot ban). Draft 2026-12-11.

| County | Portal | Coverage | Blocker |
|---|---|---|---|
| San Diego | https://courtindex.sdcourt.ca.gov/CISPublic/enter | Probate/wills from 1974; registers of actions from 2008; free | Terms (https://www.sdcourt.ca.gov/sdcourt/termsofuse) ban bots and data mining |
| Riverside | https://epublic-access.riverside.courts.ca.gov | Probate from July 1994 | Account required; name searches cost credits |
| San Bernardino | https://cap.sb-court.org | Case-number search only for guests | Login for name search; reCAPTCHA |
| Sacramento | https://services.saccourt.ca.gov/publiccaseaccess | Free after account | Account required; robots.txt 403 |

Elements 1–8 for all: manual name/case-number search only; fields are case number, decedent name, filing date, status; no APN; no sample (not lawfully retrievable); not an existing-adapter fit; join impossible without owner names (San Diego, Riverside, Sacramento metros have owner names on the parcel layer in some counties — config check needed, not done); signal `probate_open` weight 30; no config block possible. The usable probate-adjacent signal is the existing obituary matcher, which works only where the parcel layer has owner names (Ventura: 44 high matches; Imperial: 2).

## Unverified

Parcel-owner-name availability in the San Diego, Riverside and Sacramento configs; bulk-index availability from these courts.
