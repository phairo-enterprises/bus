// Manual §§10, 133: emit sorted members directly; reassembly into an object
// would reorder array-index keys and can lose an own "__proto__" member.
function dataValue(object, key, path) {
  const descriptor = Object.getOwnPropertyDescriptor(object, key);
  if (!descriptor || !descriptor.enumerable ||
      !Object.hasOwn(descriptor, "value")) {
    throw new TypeError(`Invalid data property at ${path}`);
  }
  return descriptor.value;
}

function serialize(value, path, ancestors) {
  if (value === null || typeof value === "string" ||
      typeof value === "boolean") {
    return JSON.stringify(value);
  }
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) {
      throw new TypeError(`Non-safe-integer at ${path}`);
    }
    return JSON.stringify(value);
  }
  if (typeof value !== "object") {
    throw new TypeError(`Unsupported value at ${path}: ${typeof value}`);
  }
  if (ancestors.has(value)) {
    throw new TypeError(`Cycle at ${path}`);
  }

  const array = Array.isArray(value);
  const prototype = Object.getPrototypeOf(value);
  if (array ? prototype !== Array.prototype :
      prototype !== Object.prototype && prototype !== null) {
    throw new TypeError(`Unsupported structure at ${path}`);
  }
  const keys = Reflect.ownKeys(value);
  ancestors.add(value);
  try {
    if (array) {
      const length = Object.getOwnPropertyDescriptor(value, "length").value;
      // A dense array has precisely its indices and length, with no extras.
      if (keys.length !== length + 1) {
        throw new TypeError(`Invalid array structure at ${path}`);
      }
      const items = [];
      for (let index = 0; index < length; index += 1) {
        const itemPath = `${path}[${index}]`;
        items.push(serialize(dataValue(value, String(index), itemPath),
          itemPath, ancestors));
      }
      return `[${items.join(",")}]`;
    }

    if (keys.some((key) => typeof key !== "string")) {
      throw new TypeError(`Symbol key at ${path}`);
    }
    const members = [];
    for (const key of keys.sort()) {
      const itemPath = `${path}.${key}`;
      const item = dataValue(value, key, itemPath);
      if (item === undefined) {
        throw new TypeError(`Undefined at ${itemPath}`);
      }
      members.push(`${JSON.stringify(key)}:${serialize(item, itemPath, ancestors)}`);
    }
    return `{${members.join(",")}}`;
  } finally {
    ancestors.delete(value);
  }
}

export function canonicalJson(value) {
  return serialize(value, "$", new WeakSet());
}
