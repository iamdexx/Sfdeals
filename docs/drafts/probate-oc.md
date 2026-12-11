# Spec: Probate / estate index — Orange County

> **Code Engineer: thumbs down for build. Kept as a record of what's blocked. Paid or legal decision for Deaven.**

Status: **BLOCKED.** Court terms forbid bots/data mining; name-only search; OC parcels have no owner names. Draft 2026-12-11.

## 1. Source and query example

- Probate public access: https://probatepublic.occourts.org/Home.do (checked live). A name search returns a case number; the register of actions and hearing calendar need that case number. Coverage from about 1993. Query example: manual; there is no URL parameter form.
- Terms: https://www.occourts.org/general-information/terms-and-conditions (updated 02/03/2020) forbid data mining, web harvesting and bots.

## 2. Fields

Case number, decedent/party name, case type, filing date, register of actions, calendar. No APN, no situs address.

## 3. Parsing

Not done. Needs name-based lookups per owner, which would be exactly the harvesting the terms forbid. No join key.

## 4. Sample record

None.

## 5. Restrictions

Bots/data mining/web harvesting banned. Guardianship/conservatorship/mental-health/juvenile/family files not remote (CRC 2.503(c)). Bulk indexes only via written request to the court under 2.503(g) (not sent).

## 6. Coverage

`orangeco_ca`. Existing obituary signal there: 864 obituaries in the 90-day window, but only 82 matchable owners (those named on OC tax-default notices), 0 high/medium matches on the first run.

## 7. Signal and weight

`probate_open` suggested weight 30 (not buildable).

## 8. Row schema and config

Same shape as `probate-la-county.md`. No config block possible. Alternative suggestion: the OC Clerk-Recorder index records document types `LETTERS ADMN`, `LETTERS REP`, `LTRS TESTMTRY`, `NT DEATH/TR CTF` (document types listed on the RecorderWorks portal); see `civil-judgments-oc-la-recorder.md` for access and terms status. Those are name-indexed too.

## Unverified

Whether the court would grant bulk index copies; the probate portal's captcha behavior on a form submit (not submitted).
