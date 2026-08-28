declare const brand: unique symbol;

export type Branded<TValue, TName extends string> = TValue & {
  readonly [brand]: TName;
};

export type UUID = Branded<string, "UUID">;
export type BusinessDate = Branded<string, "BusinessDate">;
export type PkrString = Branded<string, "PkrString">;
export type PkrNonnegativeString = Branded<
  string,
  "PkrNonnegativeString"
>;

export type MembershipRole = "admin" | "operator";
export type SupportedLocale = "en" | "ur";
