const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An id from a URL, before it reaches a uuid column (Postgres refuses anything else outright). */
export const isUuid = (value: string) => UUID.test(value);
