# Cashless canteen setup

## Deployment

1. Back up PostgreSQL and rehearse on a separate staging database. Deploy backend migrations with `npm run prisma:deploy` from `backend`, then generate the client and deploy the backend and frontend. Never run migrate reset on production.
2. Preserve the existing JWT, encryption and CARD_SIGNING_KEY secrets. RFID tag hashes and ID card signatures depend on the card signing key. Changing it requires relinking tags and reissuing cards.
3. Configure the college's own Razorpay gateway and webhook secret in the existing payment settings. Configure a separate HTTPS webhook URL `https://YOUR-API/api/canteen-webhooks/TENANT_ID` for `payment.captured`, `refund.processed` and `payment.dispute.created`. Use staging credentials and a separate staging database for test payments. Set `CANTEEN_ALLOW_TEST_PAYMENTS=true` only on that isolated staging server. Test credits are blocked by default and must never be mixed with live balances.
4. In College Admin → Canteen → Settings, enable the wallet and set top-up ranges, daily cap and low-balance threshold. It is disabled by default. Existing counter-only operation remains available.
5. Add menu items, prices, stock, categories, dietary tags and serving hours. Add optional preorder slots. Hours and reporting days use Asia/Kolkata.
6. Assign Canteen Staff through Staff Access. The assigned employee opens My Workspaces → Canteen Staff. Administrators also have the board. Configure an RFID device under the existing device settings, link each tag from Canteen → Wallet and use its device code and token at the counter. Tokens remain in browser memory for that interaction. QR ID cards and roll lookup are alternatives.
7. Set parent consent and alert preferences, enable the canteen alerts and configure the SMS/WhatsApp provider and approved templates. The existing messaging provider records delivery separately. The queue processes periodically; provider acceptance is not delivery.
8. Run a staging top-up, place and collect a wallet order, and check the setup wizard. Verify real payment, webhook, notification and hardware delivery independently before launch.

## Money and operations

- Wallets are created lazily. Amounts are integer paise. The database ledger is append-only; a trigger updates the balance under a row lock. Do not edit wallet balances manually.
- Parent access is limited to linked children. Parent limits can only lower the college maximum. Daily spending counts gross wallet purchases, including subsequently cancelled purchases, in the India calendar day.
- Cancellation before preparation restores tracked stock and refunds wallet purchases. A collected wallet sale can be refunded once. For cash/UPI counter sales, record and execute any actual return outside the wallet and reconcile the cash separately. Refunding a collected order does not automatically restock food.
- A source refund reserves the wallet funds before calling Razorpay. If the result is unknown, use Reconciliation → Reconcile and review the provider dashboard. A provider-confirmed failed refund restores the reserved amount to the wallet once. Disputes freeze the wallet for manual review. Resolve disputes with the gateway before making an audited adjustment or unfreezing. Never credit an uncaptured payment.
- Liability is the sum of current wallet balances, including frozen balances. Reports count collected sales; refunds are excluded from collected sales and shown separately in ledger data. Export CSV/PDF from Reports. Stock wastage must be explicitly classified when recording a negative stock change.
- Staff close their own cash day with the expected and counted amounts. A different authorized finance user approves. Optional staff deductions are exported for payroll review only; payroll is never changed automatically.
- The setup wizard’s test top-up check must be verified in staging; a fresh production database will not inherit that evidence. Live Razorpay, provider delivery, actual RFID readers, browser camera compatibility and real settlement procedures require staging verification. QR scanning requires a supported browser with camera permission and HTTPS.

## API compatibility

New order, adjustment, stock-change and top-up requests require a unique request key. Retry the same payload with the same key. Legacy order creation now requires a request key; use the new canteen endpoints for wallet orders. Legacy open orders receive pickup codes in the migration. The existing status and counter data are preserved where possible.

## Recovery

Keep database backups and provider records. Reconcile pending and disputed top-ups before making manual adjustments. An unknown order creation outcome requires checking the gateway before a new attempt. Keep test and live gateways separate. Never delete ledger rows to correct a balance.
