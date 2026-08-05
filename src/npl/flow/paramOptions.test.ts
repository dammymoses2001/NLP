import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveParamOptions } from "./paramOptions";
import { resolveWhatsAppItems } from "../channels/whatsapp/resolveItems";

test("resolveParamOptions falls back to enum when fetchOptions throws", async () => {
  const options = await resolveParamOptions(
    {
      name: "network",
      type: "string",
      required: true,
      enum: ["MTN", "GLO"],
      fetchOptions: async () => {
        throw new Error("backend down");
      },
    } as never,
    {},
  );
  assert.deepEqual(options, [
    { value: "MTN", label: "MTN" },
    { value: "GLO", label: "GLO" },
  ]);
});

test("resolveParamOptions returns [] when fetchOptions throws and no enum", async () => {
  const options = await resolveParamOptions(
    {
      name: "network",
      type: "string",
      required: true,
      fetchOptions: async () => {
        throw new Error("backend down");
      },
    } as never,
    {},
  );
  assert.deepEqual(options, []);
});

test("resolveWhatsAppItems falls back to static items when fetchItems throws", async () => {
  const items = await resolveWhatsAppItems(
    {
      buttonText: "Pick",
      fetchItems: async () => {
        throw new Error("backend down");
      },
      items: [{ id: "1", title: "MTN" }],
    } as never,
    {},
  );
  assert.deepEqual(items, [
    { id: "1", title: "MTN", description: undefined },
  ]);
});
