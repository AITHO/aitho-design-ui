import { describe, expect, it } from "vitest";
import { showValue } from "./importRows";
import { TEXT } from "./text";

describe("showValue", () => {
  it("writes numbers like Excel, without separating the thousands", () => {
    expect(showValue(5001, undefined, "en", TEXT.en)).toBe("5001");
    expect(showValue(1040.25, undefined, "it", TEXT.it)).toBe("1040,25");
  });
});
