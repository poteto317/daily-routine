import { generateId } from "@/lib/storage/core";

export const createDeviceId = (): string => generateId("device");
