#include "engine.cpp"
extern "C" void probe() {
  trace.parse(io + 8);
  auto &p = trace.now;
  Hand h{};
  for (int i = 0; i < io[50]; i++)
    h.add(io[51 + i]);
  Actions a;
  a.legal(h, p);
  (io[0] ? actor : bidder).score(a, h, p, io[1], !io[0]);
  io[100] = a.n;
  io[101] = p.leader;
  io[102] = p.led;
  io[103] = p.top;
  for (int s = 0; s < 4; s++) {
    io[104 + s] = p.won[s];
    io[108 + s] = p.mask[s];
  }
  for (int i = 0; i < a.n; i++) {
    io[112 + i] = a.m[i];
    raw[i] = a.v[i];
  }
}
