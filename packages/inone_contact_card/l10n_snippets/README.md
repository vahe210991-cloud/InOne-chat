# ARB snippets for Contact Card

Merge the contactCard-prefixed keys into the app's ARB files for en, ru and hy, then translate them for any other supported locales. Keys use a unique prefix.

The {n} and {channel} placeholders are declared as String so the host adapter can pass templates:

    moreTemplate: l10n.contactCardMore('{n}'),
    receivedTemplate: l10n.contactCardReceivedVia('{channel}'),

The state strings and retry label are included for the error-state adapter; they were not part of the approved card-face mockups and should be reviewed before exposing them in production.
