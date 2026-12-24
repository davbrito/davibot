import { randomBytes } from "node:crypto";

const SIZE = 42;

const buffer = randomBytes(SIZE);

console.log("hex:", buffer.toString("hex"));
console.log("base64:", buffer.toString("base64"));
