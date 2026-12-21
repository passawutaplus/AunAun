/** The address a First Step winner gives, checked like public.first_step_submit_address. No imports: tested alone. */
export type AddressInput = { name: string; phone: string; address: string };

/** Same limits as public.first_step_submit_address, so the form says what is missing before sending. */
export function addressOk(a: AddressInput): boolean {
  const name = a.name.trim();
  const phone = a.phone.trim();
  const address = a.address.trim();
  return (
    name.length >= 2 && name.length <= 120 && /^[0-9+() -]{9,30}$/.test(phone) && address.length >= 10 && address.length <= 600
  );
}
