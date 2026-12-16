// Lets TypeScript accept plain stylesheet imports such as import "./globals.css". Next.js only declares *.module.css,
// and newer TypeScript versions (the one built into VS Code) report side-effect imports they can't resolve.
declare module "*.css";
