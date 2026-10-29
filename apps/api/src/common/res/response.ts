import { HttpStatus } from '@nestjs/common';
import type { AssignmentNotificationSummary } from '@repo/shared';

export type ApiMeta = {
  page?: number;
  pageSize?: number;
  total?: number;
  warning?: string;
  notification?: AssignmentNotificationSummary;
  contractWarnings?: string[];
};

export class ApiResponseDto<T = unknown> {
  success: boolean;
  statusCode: number;
  message?: string;
  data?: T;
  error?: string | string[];
  meta?: ApiMeta;

  private constructor(
    payload: Pick<ApiResponseDto<T>, 'success' | 'statusCode'> &
      Partial<Omit<ApiResponseDto<T>, 'success' | 'statusCode'>>,
  ) {
    this.success = payload.success;
    this.statusCode = payload.statusCode;
    this.message = payload.message;
    this.data = payload.data;
    this.error = payload.error;
    this.meta = payload.meta;
  }

  static ok<T>(
    data?: T,
    message = 'OK',
    meta?: ApiMeta,
    statusCode = HttpStatus.OK,
  ): ApiResponseDto<T> {
    return new ApiResponseDto<T>({
      success: true,
      statusCode,
      message,
      data,
      meta,
    });
  }

  static fail<T = unknown>(
    message = 'Error',
    error?: string | string[],
    statusCode = HttpStatus.BAD_REQUEST,
  ): ApiResponseDto<T> {
    return new ApiResponseDto<T>({
      success: false,
      statusCode,
      message,
      error,
    });
  }
}
