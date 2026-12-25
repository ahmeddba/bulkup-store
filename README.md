This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Admin dashboard

`/admin` is for the store owner only. A visitor must sign in with Supabase Auth
**and** be listed in `public.admin_users`; database rules enforce the same check.

To set up an owner, once the migrations are applied:

1. In the Supabase dashboard, open Authentication > Users and add a user with an
   email and a strong password.
2. In the SQL editor, run:

   ```sql
   insert into public.admin_users (user_id)
   select id from auth.users where email = 'owner@example.com';
   ```

To remove an owner, delete their row from `admin_users`.

In new admin code, call `requireOwner()` from `src/lib/admin/auth.ts` in every
page and server action.

## Database

Migrations are in `supabase/migrations`. The catalogue tables were created before
migrations were recorded, so they appear only in the test fixture
`supabase/tests/baseline.sql`.

`supabase/tests/run.sh` applies everything to a throwaway Docker database and
checks who can read and write what.

## Orders

Checkout saves an `abandoned` order once a phone number is typed, and turns it
into `new` when the customer presses the order button. This needs one server-only
variable, `SUPABASE_SECRET_KEY` (Supabase dashboard > Project Settings > API Keys).
Never give it a `NEXT_PUBLIC_` name. Without it, customers can still order on
WhatsApp, but nothing is saved and the server logs `ORDER NOT SAVED`.

## Try everything locally

With Docker running and Node.js installed:

```bash
npm install
npm run test:local
```

This starts the shop at http://localhost:3100 against a throwaway local database
with sample products and a test owner (the login is printed). It overrides
`.env.local`, so it never uses the live database, and `Ctrl+C` deletes the test data.
