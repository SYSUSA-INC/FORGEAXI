/**
 * BL-WIN-MAP — each opportunity's market and state: the stored value
 * wins, else a guess from the source, the agency and the place.
 */
import { describe, expect, it } from "vitest";
import { buyerName, guessMarket, marketOf, stateIn } from "@/lib/opportunity-market";

describe("BL-WIN-MAP — market and state", () => {
  it("finds a state by name or by its code at the end of a place", () => {
    expect(stateIn("Commonwealth of Virginia")).toBe("VA");
    expect(stateIn("West Virginia Department of Health")).toBe("WV");
    expect(stateIn("Austin, TX 78701")).toBe("TX");
    expect(stateIn("Washington, DC")).toBe("DC");
    expect(stateIn("Fort Belvoir")).toBe("");
  });

  it("guesses each market", () => {
    expect(guessMarket({ source: "samgov", agency: "Anything" })).toEqual({ market: "federal", state: "" });
    expect(guessMarket({ agency: "Department of Veterans Affairs" }).market).toBe("federal");
    expect(guessMarket({ agency: "DEPT OF DEFENSE.DEPT OF THE ARMY" }).market).toBe("federal");
    expect(guessMarket({ agency: "University of Texas at Austin" })).toEqual({ market: "higher_ed", state: "TX" });
    expect(guessMarket({ agency: "Fairfax County Public Schools", placeOfPerformance: "Fairfax, VA" })).toEqual({ market: "k12", state: "VA" });
    expect(guessMarket({ agency: "City of Phoenix", placeOfPerformance: "Phoenix, AZ" })).toEqual({ market: "local", state: "AZ" });
    expect(guessMarket({ agency: "State of Ohio Department of Administrative Services" })).toEqual({ market: "state", state: "OH" });
    expect(guessMarket({ agency: "Texas Department of Transportation" })).toEqual({ market: "state", state: "TX" });
    expect(guessMarket({ agency: "Acme Health Systems Inc." }).market).toBe("commercial");
    expect(guessMarket({ agency: "" }).market).toBe("other");
  });

  it("a stored market wins over the guess", () => {
    expect(marketOf({ agency: "City of Phoenix", market: "state", marketState: "AZ" })).toEqual({ market: "state", state: "AZ", guessed: false });
    expect(marketOf({ agency: "City of Phoenix", placeOfPerformance: "Phoenix, AZ" })).toEqual({ market: "local", state: "AZ", guessed: true });
    expect(marketOf({ agency: "x", market: "nonsense" }).guessed).toBe(true);
  });

  it("groups buyers by a clean name", () => {
    expect(buyerName("DEPT OF DEFENSE.DEPT OF THE ARMY")).toBe("Dept of Defense");
    expect(buyerName("Veterans Affairs, Department of · Veterans Affairs")).toBe("Veterans Affairs, Department of");
    expect(buyerName("  City   of Phoenix ")).toBe("City of Phoenix");
  });
});
