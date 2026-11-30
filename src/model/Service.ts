export interface IengineLine {
    uniqueId: string;
    error?: string;
    data?: unknown;
}

export interface Ijob {
    state: string;
    message: string;
    isError: boolean;
}

export interface IapiCheckBody {
    uniqueId: string;
}

export interface IapiSearchBody {
    owner: string;
    prompt: string;
    entityList: string[];
    rowList: number[];
}

export interface IapiDeleteBody {
    owner: string;
    fileName: string;
}

export interface IapiRenameBody {
    owner: string;
    fileNameNew: string;
    fileName: string;
}

export interface IapiHtmlGenerateBody {
    owner: string;
}
