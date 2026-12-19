# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The author and other developers / "vibecoders" who build software with AI agents (Claude Code and similar). They run work groups and client conversations on WhatsApp Web and periodically need a slice of a conversation (a day, a period, "from this message down", a few selected messages) as context for an AI coding session.

## Product Purpose

A Chrome extension (Manifest V3, content scripts only) that exports WhatsApp Web messages into a package an AI agent can read: `conversa.md` (grouped by day and author, with times, forwarded/quoted markers and inline image references), `mensagens.json`, and `midia/imagens`, `midia/audios`, `midia/videos`. Success: one click from the chat to a ZIP that Claude Code understands without cleanup.

## Positioning

It reads the chat by scrolling like a person, and fetches files through WhatsApp Web's own downloader (since 1.1, 2026-12-16, at the user's request after clicking proved unreliable for attachments). Read-only, one file at a time; clicking like a person remains the fallback. Do not claim "zero risk" or "does not use WhatsApp internals". Output is shaped for AI context windows, not for archival.

## Operating Context

Lives inside web.whatsapp.com, injected over WhatsApp's own UI: a button in the chat header, a panel beside WhatsApp's message menu, a button on day separators ("Hoje", "quinta-feira"), a bar in selection mode, an export dialog, a progress pill while it scrolls, and toasts. Output is dropped into Claude Code.

## Capabilities and Constraints

- Export: from a message down, a day, today / yesterday / this week / everything, a custom date range, or selected messages; copy-as-Markdown option.
- Includes text, images (full resolution), voice messages (not marked as played), forwarded and quoted markers. Videos and document attachments (PDF, MOV, photos sent as files) as full files. Transcription on export is off by default.
- Must never insert elements inside WhatsApp's React menus (it caused misclicks such as opening a private chat). Everything floats in `<body>` except the header button.
- Read-only: never sends anything.
- Planned audience includes other developers (possible Chrome Web Store publication).

## Brand Commitments

- Name (2026-12-19, user decision): "Zap Dump"; store title "Zap Dump — exporte e transcreva conversas do WhatsApp". Earlier names: "WhatsApp for Vibecoders" (hard to say), then "ZapTexto" (2026-12-05 to 2026-12-19). Site page: tudoferramentas.com/zapdump (/zaptexto redirects). Never start the name with "WhatsApp" (store/trademark). Folder still has the old name.
- Standing preference (2026-11-16): look like a native WhatsApp Web feature — WhatsApp's own font, colors, menus, chips and dialogs, light and dark. The user rejected an own-identity "ata" world as ugly.
- The user rejected a dark + WhatsApp-green design as generic/AI-made: no generic green, no generic font, no stock icon library look, no large rounded radii, no generic card structure.

## Evidence on Hand

Real exports from the user's groups (not to be published). No logo, testimonials or metrics exist; do not invent them.

## Product Principles

1. Never get in the way of WhatsApp: no covering messages, no competing with its controls.
2. Safe for the account: read-only, one file at a time, never send anything.
3. Output for AI first: compact, structured, nothing empty.
4. Its own voice: recognizably a tool for builders, not a WhatsApp clone.

## Accessibility & Inclusion

Keyboard focus visible on all injected controls; status updates announced (aria-live); respect reduced motion.
