import { BasicPort, MetricOne } from 'vrack2-core';
export type NumericFormat = 'uint16be' | 'int16be' | 'uint32beswap' | 'int32beswap' | 'float32beswap';
/**
 * How many Holding registers one value occupies. 32 bit formats are word swapped on the
 * wire (low word first), which is what OWEN and most Chinese units do.
 */
export declare function formatWords(format?: NumericFormat): number;
export interface RegisterTransform {
    from: [number, number];
    to: [number, number];
}
export interface NumericItemSpec {
    name: string;
    title?: string;
    format?: NumericFormat;
    scale?: number;
    offset?: number;
    map?: RegisterTransform;
    precision?: number;
    invalid?: number[];
    unit?: string;
    output?: string;
    metric?: string;
    transform?: (value: number) => number;
}
export interface NumericRegisterGroup {
    kind: 'numeric';
    id: string;
    title: string;
    func: number;
    address: number;
    count?: number | string;
    defaultCount?: number;
    quantity?: number;
    format?: NumericFormat;
    scale?: number;
    offset?: number;
    map?: RegisterTransform;
    precision?: number;
    invalid?: number[];
    unit?: string;
    shareArray?: string;
    shareObject?: string;
    outputTemplate?: string;
    metricTemplate?: string;
    items?: NumericItemSpec[];
}
export interface BitRegisterGroup {
    kind: 'bits';
    id: string;
    title: string;
    func: number;
    address: number;
    count: number | string;
    defaultCount?: number;
    quantity?: number;
    shareArray?: string;
    outputTemplate?: string;
    metricTemplate?: string;
    invert?: boolean;
    invertOption?: string;
}
export interface BitWordRegisterGroup {
    kind: 'bitWords';
    id: string;
    title: string;
    func: number;
    address: number;
    count: number | string;
    defaultCount?: number;
    quantity?: number;
    wordOrder?: 'be' | 'swap';
    shareArray?: string;
    outputTemplate?: string;
    metricTemplate?: string;
    invert?: boolean;
    invertOption?: string;
}
export type RegisterGroup = NumericRegisterGroup | BitRegisterGroup | BitWordRegisterGroup;
export declare function resolveCount(group: NumericRegisterGroup | BitRegisterGroup | BitWordRegisterGroup, options: any): number;
export declare function numericQuantity(group: NumericRegisterGroup, options: any): number;
export declare function bitQuantity(group: BitRegisterGroup, options: any): number;
export declare function bitWordQuantity(group: BitWordRegisterGroup, options: any): number;
export declare function templateName(template: string | undefined, index: number): string | undefined;
export declare function buildOutputs(groups: RegisterGroup[], options: any): {
    [key: string]: BasicPort;
};
export declare function buildMetrics(groups: RegisterGroup[], options: any): {
    [key: string]: MetricOne;
};
export declare function initializeRegisterShares(ctx: any, groups: RegisterGroup[]): void;
export declare function renderRegisterMap(groups: RegisterGroup[]): string;
