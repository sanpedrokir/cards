# Vaulted Intl: where the code is

All paths are inside `C:\3Vibe1\cards\cards\`.

In Next.js the **folder name is the web address**, and each screen's file is always called `page.tsx`.
For example, Add Product is `app\cards\new\page.tsx` because its address is `vaultedintl.com/cards/new`.
The `loading.tsx` files next to some pages are only the "loading…" placeholder shown while a screen opens.

## Screens

| Screen | Page file | Main pieces it uses (in `components\`) |
|---|---|---|
| **Home / Dashboard** | `app\page.tsx` | `NeonDashboard.tsx`, `SalesTrend.tsx` (Performance chart), `CurrencyEditor.tsx`, `CollectionSwitcher.tsx` |
| **My Vault** (list) | `app\cards\page.tsx` | `CardFilterBar.tsx` (search, tabs, sort, dates), `SelectableCardGrid.tsx` (grid + mass delete), `CardTile.tsx`, `ExportCsvButton.tsx` |
| **Product details** | `app\cards\[id]\page.tsx` | `EditableAmount.tsx` (price pencils), `DeleteCardButton.tsx`, `ArchiveCardButton.tsx` |
| **Add Product** | `app\cards\new\page.tsx` | `PurchaseForm.tsx` (the form, scan/photo), `ItemFields.tsx` |
| **Sell** (pick a product) | `app\sales\page.tsx` | `SellPickerForm.tsx` (includes Trade Product), `SaleCelebration.tsx` |
| **Sell one product** | `app\cards\[id]\sell\page.tsx` | `SellForm.tsx` |
| **Account** | `app\account\page.tsx` | `InviteFriendButton.tsx`, `SignOutButton.tsx` |
| **Delete account** | `app\account\delete\page.tsx` | `DeleteAccountForm.tsx` |
| **Manage inventories** | `app\collections\page.tsx` | `CollectionManager.tsx`, `ShareCollectionPanel.tsx` |
| **Shared collection** (public link) | `app\s\[token]\page.tsx` | — |
| **Pricing / subscribe** | `app\pricing\page.tsx` | — |
| **Sign in** | `app\sign-in\page.tsx` | (the hidden "Sign in with a password instead" link is here) |
| **Sign up** | `app\sign-up\page.tsx` | — |
| **Privacy / Support** | `app\privacy\page.tsx`, `app\support\page.tsx` | — |
| **Admin** | `app\admin\page.tsx` | — |
| Admin: import products | `app\admin\import\page.tsx` | `AdminImport.tsx` |
| Admin: subscriptions | `app\admin\subscriptions\page.tsx` | — |
| Admin: deleted accounts | `app\admin\deletions\page.tsx` | — |

Shared by every screen:
- `app\layout.tsx`: the page frame.
- `components\Nav.tsx`: the top and bottom menu bars.

## Trade Product

Trade Product is part of the **Sell** screen; it has no file of its own.

| What | File |
|---|---|
| Sell screen that shows it | `app\sales\page.tsx` |
| The **Trade Product** button, the trade-in form and the "Confirm Trade" button | `components\SellPickerForm.tsx` |
| The fields for the product received in the trade (reused from Add Product, with names starting `trade_`) | `components\ItemFields.tsx` |
| What happens on **Confirm Trade**: the traded-in product is added to the vault, then yours is marked sold | `lib\actions.ts`, function `sellCard` (the trade part starts at the comment "Trade: the item received in exchange…") |
| The "Trade saved…" message afterwards | `app\cards\[id]\page.tsx` |

## Add Product: photo scan

When you tap **Upload/Scan** and pick a photo, the app reads the product details from it with AI.

| Step | File |
|---|---|
| The **Upload/Scan** button, picking the photo, filling the fields with the result | `componentsItemFields.tsx` |
| Shrinking a large photo before sending it | `libshrink-image.ts` |
| Sending the photo to the server | `libcall-action.ts` (function `scanCardPhoto`) |
| The server address that receives it (checks sign-in) | `appapiscanoute.ts` |
| **Reading the photo with AI** (Claude), the instructions it gets and the fields it returns | `libactions.ts` (function `analyzeCardPhoto`) |
| Cropping the photo to just the card or slab | `libcard-crop.ts` |
| The Add Product form around it (shows "Scanning…" on the button) | `componentsPurchaseForm.tsx` |

## Export CSV

| What | File |
|---|---|
| The button on My Vault (share sheet on iPhone, download elsewhere) | `componentsExportCsvButton.tsx` |
| Building the file: columns, wording, which products | `appapiexportoute.ts` |

## Behind the scenes (`lib\`)

| File | What's in it |
|---|---|
| `lib\store.ts` | **All database reading and saving** (products, inventories, sales, imports, share links) |
| `lib\actions.ts` | **What happens when you tap a button**: add, sell, trade, delete, edit price, import, share… |
| `lib\calculations.ts` | P/L and profit maths |
| `lib\format.ts` | Money and date formatting, currencies |
| `lib\import-parse.ts` | Reading Excel/CSV files for the admin import |
| `lib\types.ts` | What a "product" and a "sale" look like (the fields) |
| `lib\item-kinds.ts` | Field labels (Product Name, Brand / Game…) |
| `lib\collections.ts` | Inventories and the free-plan limits |
| `lib\auth-helpers.ts` | Sign-in and admin checks |
| `lib\stripe.ts` | Subscription payments |
| `lib\exchange-rates.ts` | Currency conversion |
| `sql\schema.sql` | Database table layout |

## Special links (`route.ts`: no screen)

| Link | File | What it does |
|---|---|---|
| `/api/export` | `app\api\export\route.ts` | Builds the **Export CSV** file |
| `/api/scan` | `app\api\scan\route.ts` | **Photo scan** that fills in product details |
| `/api/stripe/webhook` | `app\api\stripe\webhook\route.ts` | Receives **payment updates** from Stripe |

## Other

| What | File |
|---|---|
| Which pages need sign-in | `proxy.ts` |
| Colours, buttons and shared styles | `app\globals.css` |
| Admin import template | `public\import-template.csv` |
| App icons and logo | `public\` and `app\icon.png`, `app\apple-icon.png` |
