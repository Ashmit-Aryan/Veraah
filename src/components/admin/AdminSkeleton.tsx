/** The grey shapes an admin screen shows while it loads. Each kind has the layout of its screens. */
import { FieldShape, Line, Loading, Shape } from '../islands/Skeleton';
import { card } from './parts';

export type SkeletonKind = 'dashboard' | 'split' | 'editor' | 'grid' | 'list' | 'table' | 'form';

const times = (n: number) => Array.from({ length: n }, (_, i) => i);

const Card = ({ lines = 2 }: { lines?: number }) => (
  <div className={`${card} font-body text-small`}>
    <Line className="w-1/3" />
    {times(lines - 1).map((i) => (
      <Line key={i} className="w-2/3" />
    ))}
  </div>
);

const Table = ({ rows }: { rows: number }) => (
  <div className={card}>
    <Shape className="h-5 w-32" />
    <div className="mt-md flex flex-col">
      {times(rows).map((i) => (
        <div
          key={i}
          className="flex min-h-[44px] items-center gap-lg border-t border-blush-mauve/60"
        >
          <Shape className="h-3 w-1/4" />
          <Shape className="h-3 w-1/3" />
          <Shape className="ml-auto h-3 w-16" />
        </div>
      ))}
    </div>
  </div>
);

const Chips = () => (
  <div className="flex flex-wrap gap-xs">
    {times(3).map((i) => (
      <Shape key={i} className="h-11 w-24" />
    ))}
  </div>
);

const Cards = ({ count }: { count: number }) => (
  <div className="flex flex-col gap-sm">
    {times(count).map((i) => (
      <Card key={i} />
    ))}
  </div>
);

function shapesOf(kind: SkeletonKind) {
  switch (kind) {
    case 'dashboard':
      return (
        <>
          <Chips />
          <Card />
          <div className="grid grid-cols-2 gap-sm sm:gap-md xl:grid-cols-4">
            {times(4).map((i) => (
              <Card key={i} lines={3} />
            ))}
          </div>
          <Table rows={4} />
          <div className="grid gap-lg lg:grid-cols-2">
            <Table rows={5} />
            <Table rows={5} />
          </div>
        </>
      );
    case 'split': // a list, and what is chosen in it on the right
      return (
        <div className="grid gap-lg lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
          <div className="flex min-w-0 flex-col gap-md">
            <FieldShape />
            <Cards count={6} />
          </div>
          <Card />
        </div>
      );
    case 'editor': // a narrow list, and the editor next to it
      return (
        <div className="grid gap-lg lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-md">
            <Card />
            <FieldShape />
            <Cards count={5} />
          </div>
          <Card />
        </div>
      );
    case 'grid':
      return (
        <>
          <Shape className="h-12 w-44" />
          <div className="grid gap-lg lg:grid-cols-2 xl:grid-cols-3">
            {times(6).map((i) => (
              <Card key={i} lines={6} />
            ))}
          </div>
        </>
      );
    case 'list':
      return (
        <>
          <Chips />
          <div className="flex flex-col gap-md">
            {times(5).map((i) => (
              <Card key={i} lines={3} />
            ))}
          </div>
        </>
      );
    case 'table':
      return (
        <>
          <Chips />
          <Table rows={8} />
        </>
      );
    case 'form':
      return times(3).map((i) => (
        <div key={i} className={`${card} flex flex-col gap-md`}>
          <Shape className="h-5 w-40" />
          <div className="grid gap-md sm:grid-cols-2">
            {times(4).map((field) => (
              <FieldShape key={field} />
            ))}
          </div>
        </div>
      ));
  }
}

export const AdminSkeleton = ({ kind }: { kind: SkeletonKind }) => (
  <Loading>
    <div className="flex flex-col gap-lg">{shapesOf(kind)}</div>
  </Loading>
);
