import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";

const config = [...next, ...ts, { ignores: [".next/**", "generated/**", "public/**", "next-env.d.ts"] }];
export default config;
