// Optional native check, e.g. with libsdformat12-dev or libsdformat14-dev.
#include <iostream>
#include <sdf/Root.hh>
#include <sdf/World.hh>
#include <sdf/Model.hh>
#include <sdf/Link.hh>
#include <sdf/Collision.hh>
#include <sdf/Visual.hh>
int main(int argc, char **argv) {
  if (argc < 2) {
    std::cerr << "check_sdf world.sdf [other.sdf ...]\n";
    return 1;
  }
  int status = 0;
  for (int i = 1; i < argc; ++i) {
    sdf::Root root;
    auto errors = root.Load(argv[i]);
    for (const auto& e : errors) std::cerr << argv[i] << " " << e.Message() << "\n";
    if (!errors.empty() || !root.WorldCount()) { status = 1; continue; }
    auto world = root.WorldByIndex(0);
    if (!world->ModelCount()) { status = 1; continue; }
    auto model = world->ModelByIndex(0);
    if (!model->LinkCount()) { status = 1; continue; }
    auto link = model->LinkByIndex(0);
    std::cout << world->Name() << " models=" << world->ModelCount()
              << " static collisions=" << link->CollisionCount()
              << " static visuals=" << link->VisualCount()
              << " gravity=" << world->Gravity().Z() << "\n";
    if (!link->CollisionCount() || world->Gravity().Z() != -9.81) status = 1;
  }
  return status;
}
