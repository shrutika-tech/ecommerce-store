# E-commerce Store: Specs and Requirements

Shrutika Marne · 22 December 2026

## Goal and scope

An online electronics store with an AI shopping assistant, built as a portfolio project. Payments run in test mode only. Electronics is an assumption and can be changed.

**Final version (build all of this):** catalog, search and filters, product comparison, accounts, cart, test checkout, order history, AI assistant, admin dashboard, reviews, wishlist and deployment.

## Users

| User | Can do |
| --- | --- |
| Visitor | Browse, search, ask the assistant |
| Customer | Everything above, plus cart, checkout and order history |
| Admin | Add, edit and remove products; update order status |

## Functional requirements

| Area | Requirement |
| --- | --- |
| Accounts | Sign up, log in, log out; passwords stored hashed |
| Catalog | List with pagination, product detail page, stock count |
| Search | By name; filter by category and price |
| Cart | Add, remove, change quantity; saved per user |
| Checkout | Address, order summary, Razorpay test payment |
| Orders | Created as pending, marked paid only after the server verifies the payment signature |
| Assistant | Answers from the catalog only, links to real products, says when nothing matches |

### Also in the final version

| Area | Requirement | Data and API |
| --- | --- | --- |
| Compare | Line up product specs and highlight differences | Uses GET /api/products/:id |
| Admin dashboard | Manage products and order status | GET, PATCH /api/admin/orders |
| Reviews | Buyers rate and review; seeded ones labelled as sample data | reviews collection; GET, POST /api/products/:id/reviews |
| Wishlist | Save and remove products | wishlists collection; GET, PUT /api/wishlist |
| Deployment | Frontend on Vercel, backend on Render | Secrets set in each host’s settings |

## Non-functional requirements

- Works on phone and desktop.
- Server validates all input and calculates all prices; the browser’s prices are never trusted.
- Secrets stay in `.env` files, which are listed in `.gitignore`.
- Admin routes check the user’s role.
- Clear loading, empty and error states.

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | React with Vite, React Router |
| Backend | Node.js, Express |
| Database | MongoDB with Mongoose |
| Login | JWT with bcrypt |
| Payments | Razorpay test mode |
| AI | LangChain, an LLM and embeddings API, Qdrant (needs a new free cluster) |

## Data model

| Collection | Main fields |
| --- | --- |
| users | name, email, passwordHash, role |
| products | name, description, category, brand, price, stock, imageUrl, specs |
| carts | userId, items (productId, quantity) |
| orders | userId, items with price at purchase, total, address, status, paymentId |

## API endpoints

| Method and path | Purpose |
| --- | --- |
| POST /api/auth/register, /api/auth/login | Accounts |
| GET /api/products, /api/products/:id | Browse and search |
| POST, PUT, DELETE /api/products | Admin only |
| GET, PUT /api/cart | Read and update cart |
| POST /api/orders | Create order |
| POST /api/orders/verify | Verify payment |
| GET /api/orders | Order history |
| POST /api/assistant | Ask the shopping assistant |

## What you need

- Node.js LTS, Git and VS Code.
- MongoDB Atlas free cluster.
- Qdrant Cloud free cluster.
- Razorpay account for test keys.
- An LLM and embeddings API key (check free limits before choosing).
- About 20 to 30 sample products.

Check your tools in **PowerShell**:

```powershell
node -v
npm -v
git --version
```

## Build order and done criteria

| Stage | Done when |
| --- | --- |
| 1. Setup and catalog | Products from MongoDB show in React |
| 2. Login and cart | Cart is still there after logging in again |
| 3. Checkout | A test payment creates a paid order |
| 4. Assistant | It recommends real products within a stated budget |
| 5. GitHub | README has setup steps and screenshots, with no secrets committed |

## Design requirements

- Colours: white #FFFFFF, ink #14213D, ultramarine #2434D6, signal yellow #FFC400, cool grey #E8ECF2.
- Fonts: Bricolage Grotesque for headings, Instrument Sans for text.
- Home page opens with a large “describe what you need” search that shows matching products.
- Signature feature: a compare tray that highlights spec differences.
- Left-aligned, dense, readable product grid; mobile-first.
- No gradients, emojis, glassmorphism, scroll fade-ins or identical rounded feature cards.
- Plain copy, no invented statistics or testimonials, properly licensed photos with sources listed.

The final version is finished when every feature above works on the deployed site, on both phone and desktop.
