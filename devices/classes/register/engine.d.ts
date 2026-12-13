import { RegisterGroup } from './map';
export interface RegisterResponse {
    data: Buffer;
}
export interface RegisterApplyContext {
    options: any;
    shares: any;
    ports: {
        output: any;
    };
    metric(name: string, value: number): void;
    simpleRequest(cmd: number, addr: number, quantity: number): Promise<RegisterResponse>;
    runQueue?(): Promise<void> | void;
}
export declare function applyRegisterMap(ctx: RegisterApplyContext, groups: RegisterGroup[]): Promise<void>;
