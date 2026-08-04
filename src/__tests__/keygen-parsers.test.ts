
import { describe, expect, test } from "bun:test";
import {
  parseResource,
  parseCollection,
  readString,
  readStringOr,
  readStringArray,
  readNumber,
  readBool,
  readNested,
  readRelId,
  readRelIds,
  readUserIds,
  readRelCount,
  isObject,
} from "../keygen";

const product = {
  id: "p1",
  type: "products",
  attributes: {
    name: "Acme",
    code: "acme",
    maxMachines: 5,
    protected: true,
    tags: ["a", "b", 1, null],
    metadata: { description: "hello" },
  },
  relationships: {
    policy: { data: { id: "pol1", type: "policies" } },
    licenses: { data: [{ id: "l1" }, { id: "l2" }] },
    owner: { data: { id: "u1", type: "users" } },
  },
};

describe("isObject", () => {
  test("accepts plain objects, rejects null/undefined/primitives", () => {
    expect(isObject({})).toBe(true);
    expect(isObject({ a: 1 })).toBe(true);
    expect(isObject(null)).toBe(false);
    expect(isObject("x")).toBe(false);
    expect(isObject(undefined)).toBe(false);
  });
  test("accepts arrays (typeof-quirk; callers must check Array.isArray)", () => {
    expect(isObject([])).toBe(true);
  });
});

describe("parseResource", () => {
  test("returns the resource when id+type are strings", () => {
    expect(parseResource({ id: "x", type: "products" })).not.toBeNull();
  });
  test("rejects missing id, missing type, or non-string id", () => {
    expect(parseResource({ type: "products" })).toBeNull();
    expect(parseResource({ id: "x" })).toBeNull();
    expect(parseResource({ id: 1, type: "products" })).toBeNull();
    expect(parseResource(null)).toBeNull();
    expect(parseResource("string")).toBeNull();
  });
});

describe("parseCollection", () => {
  test("returns empty array for non-array", () => {
    expect(parseCollection(null)).toEqual([]);
    expect(parseCollection({})).toEqual([]);
    expect(parseCollection("string")).toEqual([]);
  });
  test("drops non-resource entries silently", () => {
    expect(
      parseCollection([
        { id: "a", type: "products" },
        { id: "b" },
        null,
        "junk",
        { id: "c", type: "licenses" },
      ])
    ).toEqual([
      { id: "a", type: "products" },
      { id: "c", type: "licenses" },
    ]);
  });
});

describe("readString / readStringOr / readStringArray", () => {
  test("readString returns string attr, empty string for non-string or missing", () => {
    expect(readString(product, "name")).toBe("Acme");
    expect(readString(product, "missing")).toBe("");
    expect(readString(product, "maxMachines")).toBe("");
  });
  test("readString supports dotted paths via attributes.metadata.*", () => {
    expect(readString(product, "metadata.description")).toBe("hello");
    expect(readString(product, "metadata.nope")).toBe("");
  });
  test("readStringOr: fallback fires when resource is null, NOT when key is missing", () => {
    expect(readStringOr(null, "name", "—")).toBe("—");
    expect(readStringOr(product, "missing", "fallback")).toBe("");
  });
  test("readStringArray filters non-strings out of the array", () => {
    expect(readStringArray(product, "tags")).toEqual(["a", "b"]);
  });
  test("readStringArray returns [] when attr is not an array", () => {
    expect(readStringArray(product, "name")).toEqual([]);
  });
});

describe("readNumber / readBool", () => {
  test("readNumber returns number or null", () => {
    expect(readNumber(product, "maxMachines")).toBe(5);
    expect(readNumber(product, "name")).toBeNull();
    expect(readNumber(product, "missing")).toBeNull();
  });
  test("readBool returns boolean or null (NEVER coerces truthy/falsy)", () => {
    expect(readBool(product, "protected")).toBe(true);
    expect(readBool(product, "name")).toBeNull();
    expect(readBool(product, "missing")).toBeNull();
  });
});

describe("readNested", () => {
  test("walks dotted path through nested object", () => {
    expect(readNested(product, "metadata.description")).toBe("hello");
    expect(readNested(product, "metadata.deep.nope")).toBeUndefined();
  });
  test("returns undefined when attributes is missing or not an object", () => {
    const bare = parseResource({ id: "x", type: "y" });
    expect(readNested(bare!, "anything")).toBeUndefined();
  });
});

describe("readRelId / readRelIds / readRelCount / readUserIds", () => {
  test("readRelId returns id for singular relationship", () => {
    expect(readRelId(product, "policy")).toBe("pol1");
    expect(readRelId(product, "owner")).toBe("u1");
  });
  test("readRelId returns first id when data is an array (e.g. licenses)", () => {
    expect(readRelId(product, "licenses")).toBe("l1");
  });
  test("readRelId returns '' for missing relationship", () => {
    expect(readRelId(product, "nonexistent")).toBe("");
  });
  test("readRelIds returns all ids for array relationship, [] for singular", () => {
    expect(readRelIds(product, "licenses")).toEqual(["l1", "l2"]);
    expect(readRelIds(product, "policy")).toEqual([]);
  });
  test("readRelCount reads meta.count, 0 for missing", () => {
    expect(readRelCount(product, "licenses")).toBe(0);
    const counted = parseResource({
      id: "x",
      type: "products",
      relationships: { machines: { data: [], meta: { count: 42 } } },
    });
    expect(readRelCount(counted!, "machines")).toBe(42);
    expect(readRelCount(counted!, "nope")).toBe(0);
  });
  test("readUserIds unions singular owner + plural users, dedupes", () => {
    const license = {
      id: "l1",
      type: "licenses",
      relationships: {
        user: { data: { id: "u-owner" } },
        users: { data: [{ id: "u-a" }, { id: "u-b" }, { id: "u-owner" }] },
      },
    };
    const r = parseResource(license)!;
    expect(readUserIds(r).sort()).toEqual(["u-a", "u-b", "u-owner"]);
  });
  test("readUserIds handles missing relationships without throwing", () => {
    const r = parseResource({ id: "l1", type: "licenses" })!;
    expect(readUserIds(r)).toEqual([]);
  });
});
