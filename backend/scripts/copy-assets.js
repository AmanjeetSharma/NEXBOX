import { cpSync } from "node:fs";

const source = new URL(
    "../src/infrastructure/redis/rate-limit/scripts/",
    import.meta.url
);

const destination = new URL(
    "../dist/infrastructure/redis/rate-limit/scripts/",
    import.meta.url
);

cpSync(source, destination, {
    recursive: true,
});

console.log("Lua scripts copied successfully.");