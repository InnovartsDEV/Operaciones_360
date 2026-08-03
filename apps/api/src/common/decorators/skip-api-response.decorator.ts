import { SetMetadata } from '@nestjs/common';

export const SKIP_API_RESPONSE = 'skip_api_response';

// Opt a route out of the global ResponseInterceptor envelope. Needed for
// streaming endpoints (SSE) where the controller writes its own payload and
// wrapping each chunk in ApiResponseDto would corrupt the stream.
export const SkipApiResponse = () => SetMetadata(SKIP_API_RESPONSE, true);
