import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

/** True when the backend offers demo accounts and free test money. False until it says so. */
export const useBankTestMode = () =>
  useQuery({ queryKey: ["bank-config"], queryFn: api.bank.config, staleTime: Infinity }).data?.testMode ?? false;
