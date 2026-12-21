import { describe, expect, it } from "vitest";
import { projectRef, serviceKeyMatchesProject } from "@/lib/supabase/env";

const jwt = (payload: object) => `x.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.y`;
const url = "https://abcdefghij.supabase.co";

describe("supabase settings", () => {
  it("reads the project ref from a Supabase URL", () => {
    expect(projectRef(url)).toBe("abcdefghij");
    expect(projectRef("http://localhost:54321")).toBeNull();
  });

  it("refuses a service key that belongs to another project", () => {
    expect(serviceKeyMatchesProject(jwt({ ref: "abcdefghij", role: "service_role" }), url)).toBe(true);
    expect(serviceKeyMatchesProject(jwt({ ref: "otherproject", role: "service_role" }), url)).toBe(false);
  });

  it("accepts keys it cannot check", () => {
    expect(serviceKeyMatchesProject("sb_secret_abc", url)).toBe(true);
    expect(serviceKeyMatchesProject(jwt({ role: "service_role" }), url)).toBe(true);
    expect(serviceKeyMatchesProject(jwt({ ref: "otherproject" }), "http://localhost:54321")).toBe(true);
    expect(serviceKeyMatchesProject("a.b.c", url)).toBe(true);
  });
});
