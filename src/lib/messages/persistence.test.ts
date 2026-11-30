import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadStoredDeletedIds,
  loadStoredPinnedIds,
  saveStoredDeletedIds,
  saveStoredPinnedIds,
} from "./persistence";

const USER_ID = "00000000-0000-4000-8000-000000000001";
const CONV_ID_1 = "e1b2c3d4-0000-4000-8000-000000000001";
const CONV_ID_2 = "e1b2c3d4-0000-4000-8000-000000000002";

const storageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => {
      store[key] = value.toString();
    },
    clear: () => {
      store = {};
    },
    removeItem: (key: string) => {
      delete store[key];
    },
  };
})();

describe("persistence (pinned and deleted IDs)", () => {
  beforeEach(() => {
    vi.stubGlobal("window", {
      dispatchEvent: vi.fn(),
    });
    vi.stubGlobal("localStorage", storageMock);
    storageMock.clear();
  });

  it("loads empty arrays when localStorage is empty", () => {
    expect(loadStoredPinnedIds(USER_ID)).toEqual([]);
    expect(loadStoredDeletedIds(USER_ID)).toEqual([]);
  });

  it("saves and loads pinned IDs", () => {
    saveStoredPinnedIds(USER_ID, [CONV_ID_1, CONV_ID_2]);
    expect(loadStoredPinnedIds(USER_ID)).toEqual([CONV_ID_1, CONV_ID_2]);
  });

  it("saves and loads deleted IDs", () => {
    saveStoredDeletedIds(USER_ID, [CONV_ID_1]);
    expect(loadStoredDeletedIds(USER_ID)).toEqual([CONV_ID_1]);
  });

  it("isolates pinned and deleted IDs per user", () => {
    const OTHER_USER = "00000000-0000-4000-8000-000000000002";
    saveStoredPinnedIds(USER_ID, [CONV_ID_1]);
    saveStoredPinnedIds(OTHER_USER, [CONV_ID_2]);

    expect(loadStoredPinnedIds(USER_ID)).toEqual([CONV_ID_1]);
    expect(loadStoredPinnedIds(OTHER_USER)).toEqual([CONV_ID_2]);
  });

  it("gracefully handles invalid JSON in localStorage", () => {
    storageMock.setItem(`boardinghub_pinned_${USER_ID}`, "not-valid-json");
    expect(loadStoredPinnedIds(USER_ID)).toEqual([]);
  });
});
