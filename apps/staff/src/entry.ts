import { installDropdowns } from '@cms/core';
import { mountPortalSlice } from '@cms/core/portal-slice';
import { OfficeFinance } from './officeFinance';
installDropdowns();
mountPortalSlice(document.getElementById('app')!, 'staff', new OfficeFinance());
