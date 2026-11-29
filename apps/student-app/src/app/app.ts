import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { EnvironmentBanner } from '@gymos/shared-ambiente';
import { environment } from '../environments/environment';
import { AvisoSemConexao } from './core/componentes/aviso-sem-conexao';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, EnvironmentBanner, AvisoSemConexao],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly environment = environment;
}
