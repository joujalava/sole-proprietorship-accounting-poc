# general-journal-app

## Setup

Make sure to install dependencies:

```bash
npm install
```

## Development Server

Start the development server on `http://localhost:3000`:

```bash
npm run dev
```

## Test

```bash
npm run test
```

## Database

The application uses NuxtHub with a local SQLite database and filesystem blob
storage. Development data is stored in `.data`.

After changing the schema in `server/db/schema.ts`, create and apply a
migration:

```bash
npm run db:generate
npm run db:migrate
```

Use `npm run db:studio` to inspect the database with Drizzle Studio.
