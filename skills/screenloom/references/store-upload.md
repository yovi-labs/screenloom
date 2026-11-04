# Store upload details

Read this when the user has authorized a listing update. It describes observed
Google Play behavior, not a guarantee that the UI or rules are unchanged.
Use the current page as ground truth and verify current official requirements.

## Preserve the scope

Identify the exact developer account, app and locale. A replacement screenshot
set can retain the existing title, descriptions, icon and feature graphic unless
their modification is requested. Adding a locale normally requires its own title
and short/full descriptions. Distinguish a store locale from supported app/UI
and content languages. Avoid legacy branding when the product has rebranded.

Saving a listing or uploading screenshots does not require a new mobile binary.
Do not change its immutable package identity or create a different app to upload
artwork. Preserve current publishing settings unless changing them is authorized.

## Play's asset library is an intermediate step

1. Open the correct locale and phone/tablet screenshot section. Replacing images
   in the edit form is different from permanently deleting the asset library.
   Keep local originals/history; remove only the intended listing placements.
2. **Add assets / Ajouter des composants** can open Play's side-panel asset
   library, not the operating-system file chooser. Inspect that panel before
   waiting for a chooser. If a DOM snapshot misses the side panel, inspect the
   supported accessibility representation or screenshot rather than clicking
   the same underlying button again.
3. Inside that panel, **Upload / Importer** opens the chooser. Register the
   supported `filechooser` event before triggering it; check whether multiple
   files are accepted and pass absolute local paths. Follow the browser's
   current upload documentation instead of guessing unsupported APIs.
4. Uploaded assets may attach automatically to the edited section. Wait for the
   visible upload state to settle, inspect the attached image names, and only
   select/add from the library if they are not attached. Do not add duplicates.
5. Multiple files can finish in a different order from the chosen file list.
   Sorting filenames is useful but does not prove the saved order. Compare the
   visible image order with the manifest, and reorder through the supported UI
   when necessary. Use freshly observed coordinates/locators for dragging.
6. Recheck locale identity before every replacement. A new locale may initially
   display copies of default-locale graphics. Changing those placements must
   remain scoped to the new locale. Keep existing other locales intact.

## Save and submit once

The final review screen may default back to the default language even if the
last edited locale was different. Select the intended locale there and verify
its name, copy, feature graphic and numbered screenshots before saving.

Confirm the save-success state, then inspect the publishing overview. Check
that the unsent changes match the authorized scope. Submit them when authorized
and confirm the resulting **in review** state. A quick-check progress bar is
not Google approval. Do not repeatedly submit or restart to accelerate checks.

If another review is already running, adding a locale may require restarting
the listing review and may delay it. Tell the user this concrete consequence;
proceed within existing authorization when it covers the addition, or prepare
the complete change before requesting any genuinely necessary decision.
Do not cancel unrelated releases or modify a live binary as a workaround.

Retain a screenshot showing the actual result and locale(s), with enough page
context to establish its meaning. Keep the evidence file and include it inline
when reporting an external change. Report whether publication is automatic or
managed only after reading its actual current setting. Do not promise a date.
