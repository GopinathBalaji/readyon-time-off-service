import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { CreateTimeOffRequestDto } from './dto/create-time-off-request.dto';
import { TimeOffService } from './time-off.service';

@Controller('time-off')
export class TimeOffController {
  constructor(private readonly timeOff: TimeOffService) {}

  @Post('requests')
  createRequest(@Body() dto: CreateTimeOffRequestDto) {
    return this.timeOff.createRequest(dto);
  }

  @Get('requests/:id')
  getRequest(@Param('id') id: string) {
    return this.timeOff.getRequest(id);
  }

  @Post('requests/:id/approve')
  approveRequest(@Param('id') id: string) {
    return this.timeOff.approveRequest(id);
  }

  @Post('requests/:id/reject')
  rejectRequest(@Param('id') id: string) {
    return this.timeOff.rejectRequest(id);
  }

  @Post('requests/:id/cancel')
  cancelRequest(@Param('id') id: string) {
    return this.timeOff.cancelRequest(id);
  }
}
