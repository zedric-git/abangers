import { describe, expect, it, vi } from "vitest";
import { formatRelativeNotificationTime, loadNotifications } from "./loader";

describe("formatRelativeNotificationTime", () => {
  it("formats dates less than a minute ago as Just now", () => {
    const date = new Date(Date.now() - 30 * 1000).toISOString();
    expect(formatRelativeNotificationTime(date)).toBe("Just now");
  });

  it("formats dates within the hour as X mins ago", () => {
    const date = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    expect(formatRelativeNotificationTime(date)).toBe("15 mins ago");
  });

  it("formats 1 minute as 1 min ago", () => {
    const date = new Date(Date.now() - 60 * 1000).toISOString();
    expect(formatRelativeNotificationTime(date)).toBe("1 min ago");
  });

  it("formats dates within 24 hours as X hours ago", () => {
    const date = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
    expect(formatRelativeNotificationTime(date)).toBe("3 hours ago");
  });

  it("formats 1 hour as 1 hour ago", () => {
    const date = new Date(Date.now() - 3600 * 1000).toISOString();
    expect(formatRelativeNotificationTime(date)).toBe("1 hour ago");
  });

  it("formats dates within 7 days as X days ago", () => {
    const date = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString();
    expect(formatRelativeNotificationTime(date)).toBe("2 days ago");
  });
});

describe("loadNotifications", () => {
  it("maps database rows into typed NotificationItem list", async () => {
    const fakeData = [
      {
        id: "11b2c3d4-0000-4000-8000-000000000001",
        user_id: "user-123",
        type: "visit_request_confirmed",
        title: "Visit Confirmed",
        message: "Your visit request was confirmed",
        link: "/dashboard/renter/visits",
        read: false,
        created_at: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
      },
      {
        id: "11b2c3d4-0000-4000-8000-000000000002",
        user_id: "user-123",
        type: "message_new",
        title: "New Message",
        message: "Hello from landlord",
        link: "/dashboard/renter/messages",
        read: true,
        created_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
      },
    ];

    const fakeClient = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({ data: fakeData, error: null }),
            }),
          }),
        }),
      }),
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await loadNotifications(fakeClient as any, "user-123");
    expect(result.ok).toBe(true);
    expect(result.notifications).toHaveLength(2);
    expect(result.notifications[0]?.category).toBe("visit");
    expect(result.notifications[0]?.actionLabel).toBe("View Visit");
    expect(result.notifications[0]?.unread).toBe(true);

    expect(result.notifications[1]?.category).toBe("message");
    expect(result.notifications[1]?.actionLabel).toBe("Reply to Chat");
    expect(result.notifications[1]?.unread).toBe(false);
  });

  it("returns { ok: false, notifications: [] } on query failure", async () => {
    const fakeClient = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({
                data: null,
                error: { message: "Network error", code: "500" },
              }),
            }),
          }),
        }),
      }),
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await loadNotifications(fakeClient as any, "user-123");
    expect(result.ok).toBe(false);
    expect(result.notifications).toEqual([]);
  });
});
