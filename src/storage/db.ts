import { openDB, DBSchema, IDBPDatabase } from "idb";
import { IndexedPage } from "../types";

interface SecondBrainDB extends DBSchema {
  pages: {
    key: string;
    value: IndexedPage;
    indexes: { "by-date": number; "by-domain": string };
  };
}

const DB_NAME = "second-brain-vector-store";
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<SecondBrainDB>> | null = null;

export function getDB(): Promise<IDBPDatabase<SecondBrainDB>> {
  if (!dbPromise) {
    dbPromise = openDB<SecondBrainDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const store = db.createObjectStore("pages", { keyPath: "id" });
        store.createIndex("by-date", "indexedAt");
        store.createIndex("by-domain", "domain");
      }
    });
  }
  return dbPromise;
}

export async function saveIndexedPage(page: IndexedPage): Promise<void> {
  const db = await getDB();
  await db.put("pages", page);
}

export async function getAllIndexedPages(): Promise<IndexedPage[]> {
  const db = await getDB();
  return db.getAllFromIndex("pages", "by-date");
}

export async function getPageById(id: string): Promise<IndexedPage | undefined> {
  const db = await getDB();
  return db.get("pages", id);
}

export async function deletePageById(id: string): Promise<void> {
  const db = await getDB();
  await db.delete("pages", id);
}

export async function clearAllPages(): Promise<void> {
  const db = await getDB();
  await db.clear("pages");
}
