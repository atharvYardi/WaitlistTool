import { Routes } from '@angular/router';

import { MainLayoutComponent } from './layout/main-layout/main-layout.component';

import { HelpPageComponent } from './features/help/help-page.component';

import { SourceDataComponent } from './features/source-data/source-data.component';

import { GenerateEtlComponent } from './features/generate-etl/generate-etl.component';

import { VerifyDataComponent } from './features/generate-etl/verify-data/verify-data.component';

import { CreateEtlComponent } from './features/generate-etl/create-etl/create-etl.component';

import { ReviewDuplicatesComponent } from './features/generate-etl/review-duplicates/review-duplicates.component';

export const routes: Routes = [
  { path: 'help', redirectTo: 'help/getting-started', pathMatch: 'full' },
  { path: 'help/:id', component: HelpPageComponent },
  {
    path: '',
    component: MainLayoutComponent,
    children: [
      { path: '', redirectTo: 'source-data', pathMatch: 'full' },
      { path: 'source-data', component: SourceDataComponent, data: { breadcrumb: 'Waitlist Data' } },
      {
        path: 'generate-etl',
        component: GenerateEtlComponent,
        data: { breadcrumb: 'Generate ETL' },
        // CM `affreportingmenu-routing.module.ts`: one child route per side menu tab.
        children: [
          { path: '', redirectTo: 'verify-data', pathMatch: 'full' },
          { path: 'verify-data', component: VerifyDataComponent, data: { breadcrumb: 'Verify Data' } },
          { path: 'review-duplicates', component: ReviewDuplicatesComponent, data: { breadcrumb: 'Review Duplicates' } },
          { path: 'create-etl-files', component: CreateEtlComponent, data: { breadcrumb: 'Create ETL Files' } }
        ]
      },
      { path: 'instructions', redirectTo: 'help/getting-started', pathMatch: 'full' },
      // Earlier page names.
      { path: 'waitlist-data', redirectTo: 'source-data', pathMatch: 'full' },
      { path: 'validation-etl/results-log', redirectTo: 'generate-etl/verify-data', pathMatch: 'full' },
      { path: 'validation-etl', redirectTo: 'generate-etl', pathMatch: 'full' },
      { path: 'import-data', redirectTo: 'source-data', pathMatch: 'full' },
      { path: 'review-data', redirectTo: 'source-data', pathMatch: 'full' },
      { path: 'preferences', redirectTo: 'source-data', pathMatch: 'full' }
    ]
  }
];
