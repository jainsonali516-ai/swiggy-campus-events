# Swiggy MCP samples (spike, 20 Dec 2026)

Real responses from `https://mcp.swiggy.com/food`, saved by `npm run spike`.
Personal data (address text, phone numbers) is masked. No order was placed.

## Findings
- `tools/list` returned **20 tools**, the same names as the docs (see `tools-list.json`).
- Responses carry the data directly in `structuredContent` (there is no `{success, data}` wrapper).
  `get_food_cart` is the exception: its cart is in `structuredContent.data`.
- `content[0].text` is a human-readable summary written for chat assistants. The app ignores it.

## Field mapping to our models
| Swiggy field | Our field |
|---|---|
| `search_restaurants` → `restaurants[].id / name / cuisines / costForTwo / areaName / availabilityStatus` | restaurant search results |
| `get_restaurant_menu` → `categories[].title` | `menu_items.category` |
| `categories[].items[].name / price / isVeg / inStock` | `name / price (draft) / is_veg / is_available` |
| `search_menu` → `items[].menu_item_id, restaurant_id` | ids needed by `update_food_cart` |
| `get_addresses` → `resolution.defaultAddressId` | `swiggy_connection.address_id` |

`update_food_cart` cart item: `{ menu_item_id, quantity, variants?, variantsV2?, addons? }`.
Most dishes have add-ons, and only 1 of the 10 search results was a plain in-stock dish.

## Fallback data (`fallback/`)
Three real Swiggy restaurants with their full menus (Biryani Blues, Giri Momos Wala, Dosa Coffee: 262 items),
saved by `node server/scripts/build-fallback.js`. If Swiggy can't be reached, or `SWIGGY_FORCE_FALLBACK=true`,
the app serves these and shows a **"Simulated Swiggy data"** label. Manual menu entry never depends on Swiggy.

## Cart behaviour (tested 20 Dec 2026, cart emptied afterwards)
- `update_food_cart` **replaces** the whole cart with the `cartItems` sent (it does not add to it).
  Quantity 0 is rejected, so to remove a dish the app sends the list without it. An empty cart means `flush_food_cart`.
- A cart holds one restaurant. Sending another restaurant replaces the cart.
- `get_food_cart` → `data.data.items[]`: `menu_item_id`, `name`, `quantity`, `final_price`, and `is_veg` as **text: "1" = veg, "2" = non-veg**.
  `data.data.pricing`: `item_total`, `delivery_charge`, `delivery_charge_strikeoff`, `taxes_and_charges`, `to_pay`.
- Long-idle MCP sessions can fail with `fetch failed`. The client starts a fresh session after 2 idle minutes and retries once on network errors.
