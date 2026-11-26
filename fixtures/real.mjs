// Bundled against each actual Angular major by scripts/build-fixture.mjs.
import "zone.js";
import "@angular/compiler";
import * as ng from "@angular/core";
import * as platformBrowser from "@angular/platform-browser";
const { BrowserModule } = platformBrowser;
import { platformBrowserDynamic } from "@angular/platform-browser-dynamic";
const major = Number(ng.VERSION.major);
const signalKey = ["sig", "nal"].join(""),
  computedKey = ["com", "puted"].join(""),
  bootstrapKey = ["bootstrap", "Application"].join(""),
  zonelessKey = ["provide", "ZonelessChangeDetection"].join("");
const isStandalone = major >= 14 && location.search.includes("standalone");
const standalone = major >= 14 ? { standalone: isStandalone } : {};
class ScopedService {
  constructor() {
    this.id = 1;
  }
}
ng.Injectable()(ScopedService);
class ChildComponent {
  constructor() {
    if (major >= 14 && ng.inject) this.service = ng.inject(ScopedService);
    if (ng[signalKey]) {
      this.count = ng[signalKey](2);
      this.doubled = ng[computedKey](() => this.count() * 2);
    }
  }
  get display() {
    return this.doubled ? this.doubled() : 4;
  }
}
ng.Component({
  selector: "app-child",
  template: "<div>child {{display}}</div>",
  providers: [ScopedService],
  ...standalone,
})(ChildComponent);
class AppComponent {}
ng.Component({
  selector: "app-root",
  template: "<main><app-child></app-child><app-child></app-child></main>",
  ...standalone,
  ...(isStandalone ? { imports: [ChildComponent] } : {}),
})(AppComponent);
class AppModule {}
if (!isStandalone)
  ng.NgModule({
    imports: [BrowserModule],
    declarations: [AppComponent, ChildComponent],
    bootstrap: [AppComponent],
  })(AppModule);
if (location.search.includes("prod")) ng.enableProdMode();
// Bracket access keeps the fixture compatible with majors that expose only one
// of these version-specific APIs and avoids bundlers treating the fallback as dead.
const experimentalZoneless = [
  "provideExperimental",
  "ZonelessChangeDetection",
].join("");
const zoneless =
  location.search.includes("zoneless") &&
  (ng[zonelessKey] || ng[experimentalZoneless]);
const promise = isStandalone
  ? platformBrowser[bootstrapKey](AppComponent, {
      providers: zoneless ? [zoneless()] : [],
    })
  : platformBrowserDynamic().bootstrapModule(AppModule);
promise.then(
  () => {
    window.fixtureReady = true;
  },
  (e) => {
    window.fixtureError = String(e);
    console.error(e);
  },
);
