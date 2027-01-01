# State

## Done
- Stage 1: folders, portrait, footer credit (Obed Agyemang, 2026, as Obed asked), footer note, privacy text and FAQ answer.
- Stages 2 and 4: tables, six destinations, access rules and functions are live in the Supabase project `angela-travels`.
- Stages 3, 5, 6 and 7: every page is built.
- Supabase sign-in settings: Confirm email off, anonymous sign-ins off, minimum password length 8.
- Stage 8: tested on a local copy of the database with one admin and two customers.

## Left

- Put the site live, then repeat section 9 of the brief on the live address.
- Make the test admin and two test customers.

## Decisions
- "Today" is the UTC date on the pages and in the database.
- Prices are whole US dollars and made up. Rome is 120 to match the brief's example.
- Dashboard dates filter by when an order was placed. The order list filters by departure date.
- Admins cannot place orders. Orders are written only by database functions.
- `orders` has two extra columns: `version` spots two people editing at once, `request_id` stops a double click making two orders.
