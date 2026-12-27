import { describe, expect, it } from "vitest";
import { HttpError } from "../../http/errors.js";
import { nextOrderStatus, requireOrderTransition } from "./state-machine.js";

describe("order state machine", () => {
  it("allows the documented transitions", () => {
    expect(nextOrderStatus("FUNDED", "purchase")).toBe("PURCHASED");
    expect(nextOrderStatus("FUNDED", "cancel")).toBe("REFUNDED");
    expect(nextOrderStatus("PURCHASED", "ship")).toBe("IN_TRANSIT");
    expect(nextOrderStatus("IN_TRANSIT", "release")).toBe("COMPLETED");
    expect(nextOrderStatus("FUNDED", "dispute")).toBe("DISPUTED");
    expect(nextOrderStatus("PURCHASED", "dispute")).toBe("DISPUTED");
    expect(nextOrderStatus("IN_TRANSIT", "dispute")).toBe("DISPUTED");
    expect(nextOrderStatus("DISPUTED", "resolveComplete")).toBe("COMPLETED");
    expect(nextOrderStatus("DISPUTED", "resolveRefund")).toBe("REFUNDED");
  });

  it("rejects forbidden transitions with 409", () => {
    expect(nextOrderStatus("FUNDED", "ship")).toBeNull();
    expect(nextOrderStatus("FUNDED", "release")).toBeNull();
    expect(nextOrderStatus("PURCHASED", "cancel")).toBeNull();
    expect(nextOrderStatus("PURCHASED", "release")).toBeNull();
    expect(nextOrderStatus("IN_TRANSIT", "purchase")).toBeNull();
    expect(nextOrderStatus("COMPLETED", "release")).toBeNull();
    expect(nextOrderStatus("REFUNDED", "cancel")).toBeNull();
    expect(nextOrderStatus("DISPUTED", "ship")).toBeNull();

    expect(() => requireOrderTransition("PURCHASED", "cancel")).toThrow(HttpError);
    try {
      requireOrderTransition("COMPLETED", "release");
    } catch (error) {
      expect(error).toBeInstanceOf(HttpError);
      expect((error as HttpError).status).toBe(409);
      expect((error as HttpError).code).toBe("INVALID_ORDER_STATE");
    }
  });
});
