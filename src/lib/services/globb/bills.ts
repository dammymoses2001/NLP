import type { ParamOption, ParamOptionsCtx } from "../../../npl/types";
import { normalizeProviderName } from "../../../npl/presets/networks";

export { normalizeProviderName };
import { globbApi } from "./client";

export interface BillProvider {
  id: number;
  productName: string;
  slug: string;
  image?: string;
  createdAt?: string;
}

interface ProvidersApiResponse {
  success: boolean;
  data?: {
    total?: number;
    limit?: number;
    skip?: number;
    data?: BillProvider[];
  };
  message?: string;
}


export async function fetchBillProviders(): Promise<BillProvider[]> {
  const { data } = await globbApi.get<ProvidersApiResponse>("/bills/providers");
  console.log("fetchBillProviders", data);
  const list = data?.data?.data;
  return Array.isArray(list) ? list : [];
}

/** Networks for slot fill + WhatsApp list — value/id is provider id from API. */
export async function fetchNetworks(
  _ctx: ParamOptionsCtx = {},
): Promise<ParamOption[]> {
  const providers = await fetchBillProviders();
  return providers.map((provider) => ({
    value: String(provider.id),
    label: normalizeProviderName(provider.productName),
    slug: provider.slug,
  }));
}

export function providerToWhatsAppItem(provider: BillProvider) {
  return {
    id: String(provider.id),
    title: normalizeProviderName(provider.productName),
    description: provider.slug,
  };
}
